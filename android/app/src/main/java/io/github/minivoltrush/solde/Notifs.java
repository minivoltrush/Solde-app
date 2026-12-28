package io.github.minivoltrush.solde;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import org.json.JSONArray;
import org.json.JSONObject;

/* Notifications du reste à vivre : le texte de chaque jour est préparé par l'app. */
final class Notifs {
  static final String CH = "reste";
  static SharedPreferences prefs(Context c) { return c.getSharedPreferences("notif", Context.MODE_PRIVATE); }

  static void save(Context c, String plan, boolean on, int h, int m, boolean weekly) {
    prefs(c).edit().putString("plan", plan).putBoolean("on", on).putInt("h", h).putInt("m", m).putBoolean("weekly", weekly).apply();
    schedule(c);
    Widget.refresh(c);
  }

  static PendingIntent alarmIntent(Context c) {
    return PendingIntent.getBroadcast(c, 1, new Intent(c, NotifReceiver.class), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
  }

  static void schedule(Context c) {
    AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
    PendingIntent pi = alarmIntent(c);
    am.cancel(pi);
    SharedPreferences p = prefs(c);
    if (!p.getBoolean("on", false) && p.getString("alerts", "[]").length() < 3) return; /* ni notification du jour ni alerte de cours */
    LocalDateTime next = LocalDate.now().atTime(p.getInt("h", 20), p.getInt("m", 0));
    if (!next.isAfter(LocalDateTime.now())) next = next.plusDays(1);
    long at = next.atZone(ZoneId.systemDefault()).toInstant().toEpochMilli();
    am.setInexactRepeating(AlarmManager.RTC_WAKEUP, at, AlarmManager.INTERVAL_DAY, pi);
  }

  /* Alertes de cours : vérifiées une fois par jour, à l'heure de la notification (réseau, hors fil principal). La règle est dans Alertes.java.
     Un titre en échec n'arrête pas les autres : il sera relu le lendemain. L'état de chaque alerte ({ clé: { in, d, p } }) est gardé dans
     « alertsHit », que l'app relit à l'ouverture (pont alertsHit). Une alerte envoyée avant la 4.3.29 ({ sym, name, above, below }) se lit encore. */
  static void alerts(Context c) {
    java.util.List<String> rung = new java.util.ArrayList<>(); String title = "", body = "", x = "";
    try {
      JSONArray a = new JSONArray(prefs(c).getString("alerts", "[]")); if (a.length() == 0 || !Net.ok(c, "cours")) return;
      JSONObject st = new JSONObject(prefs(c).getString("alertsHit", "{}")); java.util.Map<String, Double> px = new java.util.HashMap<>(); long t0 = System.currentTimeMillis();
      for (int i = 0; i < a.length(); i++) for (String side : new String[]{ "below", "above" }) try {
        JSONObject o = a.getJSONObject(i); double v = !o.has("side") ? o.optDouble(side, 0) : side.equals(o.getString("side")) ? o.getDouble("v") : 0; if (!(v > 0)) continue;
        String sym = o.getString("sym"), key = o.optString("key", sym + "|" + side), u = " " + o.optString("cur", "");
        if (!px.containsKey(sym)) { px.put(sym, null); if (System.currentTimeMillis() - t0 < 30000) { JSONObject r = WidgetKit.yahoo(c, sym, "?range=1d&interval=1d"); if (r != null) px.put(sym, r.getJSONObject("meta").getDouble("regularMarketPrice")); } }
        Double p = px.get(sym); if (p == null || !(p > 0)) continue;
        JSONObject was = st.optJSONObject(key); Alertes.Etat e = new Alertes.Etat(); if (was != null) { e.in = was.optBoolean("in"); if (was.has("d")) { e.d = was.getString("d"); e.p = was.getDouble("p"); } }
        boolean once = o.optBoolean("once"), ring = Alertes.controle(e, side, v, p, once, LocalDate.now().toString());
        JSONObject now = new JSONObject().put("in", e.in); if (e.d != null) now.put("d", e.d).put("p", e.p); st.put(key, now);
        if (!ring) continue;
        title = o.optString("name", sym) + " " + Alertes.cote(side) + (WidgetKit.num(v, 2) + u).trim(); body = "Le cours est à " + (WidgetKit.num(p, 2) + u).trim() + "." + (once ? " L'alerte s'éteint." : ""); x = "line:" + sym;
        rung.add(title + " (" + (WidgetKit.num(p, 2) + u).trim() + ")");
      } catch (Exception e) { }
      prefs(c).edit().putString("alertsHit", st.toString()).apply();
    } catch (Exception e) { }
    if (rung.size() == 1) show(c, title, body, 2, false, x, ""); else if (!rung.isEmpty()) show(c, rung.size() + " alertes de cours", String.join("\n", rung), 2, false, "invest", "");
  }

  static void fire(Context c) { Widget.refresh(c); daily(c); alerts(c); }

  static void daily(Context c) {
    SharedPreferences p = prefs(c);
    if (!p.getBoolean("on", false)) return;
    if (p.getBoolean("weekly", false) && LocalDate.now().getDayOfWeek() != DayOfWeek.MONDAY) return;
    String title = "Solde", body = "Ouvrez Solde pour actualiser votre reste à vivre.", x = "", bt = "";
    try {
      JSONArray a = new JSONArray(p.getString("plan", "[]"));
      String today = LocalDate.now().toString();
      for (int i = 0; i < a.length(); i++) {
        JSONObject o = a.getJSONObject(i);
        if (today.equals(o.getString("d"))) { title = o.getString("t"); body = o.getString("b"); x = o.optString("x", ""); bt = o.optString("bt", ""); break; }
      }
    } catch (Exception e) { }
    if (title.isEmpty()) return; // rien à signaler aujourd'hui
    show(c, title, body, 1, true, x, bt);
  }

  static void show(Context c, String title, String body) { show(c, title, body, 1, true); }

  static void show(Context c, String title, String body, int id, boolean action) { show(c, title, body, id, action, "", ""); }

  static void show(Context c, String title, String body, int id, boolean action, String x, String bt) {
    /* la notification du jour (id 1, avec boutons) est gardée pour être redessinée après une saisie (ReplyReceiver) */
    if (id == 1 && action) try { prefs(c).edit().putString("last", new JSONObject().put("t", title).put("b", body).put("x", x).put("bt", bt).toString()).putString("done", "[]").apply(); } catch (Exception e) { }
    build(c, title, body, id, action, x, bt, new java.util.HashSet<>(), false);
  }

  /* ---------- Saisie depuis la notification : un bouton par compte (réponse directe), au plus 3 boutons en tout ----------
     Carte à débit différé (option de l'app, setQuick) : on note un achat, pas un solde, et le bouton reste pour le suivant. */
  static boolean card(Context c) { try { return new JSONObject(prefs(c).getString("quick", "{}")).has("card"); } catch (Exception e) { return false; } }
  static final String KEY = "solde";
  static String eur(long a) { return String.format(java.util.Locale.FRANCE, "%,.2f €", a / 100.0); }
  /* redessine la notification du jour après une saisie (entered = { id, nom, montant } ; un achat : { "card", lieu, montant }) ou un montant refusé (err) */
  static void reshow(Context c, String err, String[] entered) {
    SharedPreferences p = prefs(c); boolean card = card(c);
    try {
      JSONObject last = new JSONObject(p.getString("last", "{}"));
      JSONArray done = new JSONArray(p.getString("done", "[]")), nd = new JSONArray();
      if (entered != null) { for (int k = 0; k < done.length(); k++) if (card || !done.getJSONObject(k).optString("id").equals(entered[0])) nd.put(done.get(k)); nd.put(new JSONObject().put("id", entered[0]).put("n", entered[1]).put("v", entered[2])); done = nd; p.edit().putString("done", done.toString()).apply(); }
      String title = last.optString("t", "Solde"), body = last.optString("b", "");
      java.util.Set<String> ids = new java.util.HashSet<>();
      if (done.length() > 0) {
        StringBuilder sb = new StringBuilder();
        for (int k = 0; k < done.length(); k++) { JSONObject o = done.getJSONObject(k); if (!card) ids.add(o.optString("id")); sb.append(k > 0 ? " · " : "").append(card ? (o.optString("v") + " " + o.optString("n")).trim() : o.optString("n") + " " + o.optString("v")); }
        title = card ? done.length() > 1 ? done.length() + " achats notés" : "Achat noté" : done.length() > 1 ? "Soldes saisis" : "Solde saisi"; body = sb + "\nLe reste à vivre se recalcule à l'ouverture de Solde.";
      }
      if (err != null) body = err + (body.isEmpty() ? "" : "\n" + body);
      build(c, title, body, 1, true, last.optString("x", ""), last.optString("bt", ""), ids, true);
    } catch (Exception e) { }
  }
  static Notification.Action replyAct(Context c, String id, String name, int rc) {
    Intent i = new Intent(c, ReplyReceiver.class).putExtra("bank", id).putExtra("name", name);
    PendingIntent pi = PendingIntent.getBroadcast(c, rc, i, (android.os.Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0) | PendingIntent.FLAG_UPDATE_CURRENT);
    Notification.Action.Builder b = new Notification.Action.Builder(null, name, pi).addRemoteInput(new android.app.RemoteInput.Builder(KEY).setLabel("card".equals(id) ? "Montant, puis le lieu si vous voulez" : "Solde " + name + ", en €").build()).setAllowGeneratedReplies(false);
    if (android.os.Build.VERSION.SDK_INT >= 28) b.setSemanticAction(Notification.Action.SEMANTIC_ACTION_REPLY);
    return b.build();
  }
  /* boutons : « Fixer la semaine » s'il le faut, puis un par compte pas encore saisi s'ils tiennent tous, sinon « Mettre à jour » */
  static Notification.Action[] actions(Context c, boolean action, String bt, java.util.Set<String> done) {
    java.util.List<Notification.Action> L = new java.util.ArrayList<>();
    if (!action) return new Notification.Action[0];
    if ("week".equals(bt)) L.add(act(c, "Fixer la semaine", "week", 5));
    java.util.List<String[]> R = new java.util.ArrayList<>();
    try { JSONArray a = new JSONArray(prefs(c).getString("reply", "[]")); for (int k = 0; k < a.length(); k++) { JSONObject o = a.getJSONObject(k); R.add(new String[]{ o.getString("id"), o.getString("n") }); } } catch (Exception e) { }
    if (!R.isEmpty() && L.size() + R.size() <= 3) { for (int k = 0; k < R.size(); k++) if (!done.contains(R.get(k)[0])) L.add(replyAct(c, R.get(k)[0], R.get(k)[1], 20 + k)); }
    else if (done.isEmpty()) L.add(card(c) ? act(c, "Noter un achat", "achat", 4) : act(c, "Mettre à jour", "update", 4));
    return L.toArray(new Notification.Action[0]);
  }

  static void build(Context c, String title, String body, int id, boolean action, String x, String bt, java.util.Set<String> done, boolean quiet) {
    NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
    nm.createNotificationChannel(new NotificationChannel(CH, "Reste à vivre", NotificationManager.IMPORTANCE_DEFAULT));
    Intent oi = new Intent(c, MainActivity.class); if (!x.isEmpty()) oi.putExtra("action", x); else if (title.startsWith("🧾")) oi.putExtra("action", "recap");
    PendingIntent open = PendingIntent.getActivity(c, id == 1 ? 0 : 100 + id, oi, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    Notification pub = new Notification.Builder(c, CH).setSmallIcon(R.drawable.ic_notif).setContentTitle("Solde").setContentText(id == WrapReceiver.ID ? "Votre semaine en Bourse est prête." : id == 2 ? "Une alerte de cours a sonné." : "Votre reste à vivre du jour est prêt.").build();
    Notification n = new Notification.Builder(c, CH)
      .setSmallIcon(R.drawable.ic_notif).setColor(0xFF2236D9)
      .setContentTitle(title).setContentText(body).setStyle(new Notification.BigTextStyle().bigText(body))
      .setContentIntent(open).setAutoCancel(true).setOnlyAlertOnce(quiet)
      .setActions(actions(c, action, bt, done))
      .setVisibility(Notification.VISIBILITY_PRIVATE).setPublicVersion(pub).build();
    try { nm.notify(id, n); } catch (SecurityException e) { }
  }

  static Notification.Action act(Context c, String label, String a, int rc) {
    return new Notification.Action.Builder(null, label, PendingIntent.getActivity(c, rc, new Intent(c, MainActivity.class).putExtra("action", a), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT)).build();
  }
}
