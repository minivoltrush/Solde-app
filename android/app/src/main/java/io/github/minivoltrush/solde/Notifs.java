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
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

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
    if (!p.getBoolean("on", false)) return;
    LocalDateTime next = LocalDate.now().atTime(p.getInt("h", 20), p.getInt("m", 0));
    if (!next.isAfter(LocalDateTime.now())) next = next.plusDays(1);
    long at = next.atZone(ZoneId.systemDefault()).toInstant().toEpochMilli();
    am.setInexactRepeating(AlarmManager.RTC_WAKEUP, at, AlarmManager.INTERVAL_DAY, pi);
  }

  /* Alertes de cours : vérifiées au moment de la notification (réseau, hors fil principal) */
  static String alerts(Context c) {
    StringBuilder out = new StringBuilder();
    try {
      JSONArray a = new JSONArray(prefs(c).getString("alerts", "[]"));
      for (int i = 0; i < a.length(); i++) {
        JSONObject o = a.getJSONObject(i);
        HttpURLConnection h = (HttpURLConnection) new URL("https://query1.finance.yahoo.com/v8/finance/chart/" + java.net.URLEncoder.encode(o.getString("sym"), "UTF-8") + "?range=1d&interval=1d").openConnection();
        h.setConnectTimeout(8000); h.setReadTimeout(8000); h.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 14) Chrome/124 Mobile");
        InputStream in = h.getInputStream(); ByteArrayOutputStream bo = new ByteArrayOutputStream(); byte[] buf = new byte[8192]; int k;
        while ((k = in.read(buf)) > 0) bo.write(buf, 0, k); in.close();
        double price = new JSONObject(bo.toString("UTF-8")).getJSONObject("chart").getJSONArray("result").getJSONObject(0).getJSONObject("meta").getDouble("regularMarketPrice");
        double up = o.optDouble("above", 0), dn = o.optDouble("below", 0);
        String name = o.optString("name", o.getString("sym"));
        if (up > 0 && price >= up) out.append(name).append(" au-dessus de ").append(String.format(java.util.Locale.FRANCE, "%.2f", up)).append(" (").append(String.format(java.util.Locale.FRANCE, "%.2f", price)).append("). ");
        if (dn > 0 && price <= dn) out.append(name).append(" sous ").append(String.format(java.util.Locale.FRANCE, "%.2f", dn)).append(" (").append(String.format(java.util.Locale.FRANCE, "%.2f", price)).append("). ");
      }
    } catch (Exception e) { }
    return out.toString().trim();
  }

  static void fire(Context c) {
    SharedPreferences p = prefs(c);
    Widget.refresh(c);
    String al = alerts(c);
    if (!al.isEmpty()) show(c, "Alerte de cours", al, 2, false);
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

  /* ---------- Saisie depuis la notification : un bouton par compte (réponse directe), au plus 3 boutons en tout ---------- */
  static final String KEY = "solde";
  static String eur(long a) { return String.format(java.util.Locale.FRANCE, "%,.2f €", a / 100.0); }
  /* redessine la notification du jour après une saisie (entered = { id, nom, montant }) ou un montant refusé (err) */
  static void reshow(Context c, String err, String[] entered) {
    SharedPreferences p = prefs(c);
    try {
      JSONObject last = new JSONObject(p.getString("last", "{}"));
      JSONArray done = new JSONArray(p.getString("done", "[]")), nd = new JSONArray();
      if (entered != null) { for (int k = 0; k < done.length(); k++) if (!done.getJSONObject(k).optString("id").equals(entered[0])) nd.put(done.get(k)); nd.put(new JSONObject().put("id", entered[0]).put("n", entered[1]).put("v", entered[2])); done = nd; p.edit().putString("done", done.toString()).apply(); }
      String title = last.optString("t", "Solde"), body = last.optString("b", "");
      java.util.Set<String> ids = new java.util.HashSet<>();
      if (done.length() > 0) {
        StringBuilder sb = new StringBuilder();
        for (int k = 0; k < done.length(); k++) { JSONObject o = done.getJSONObject(k); ids.add(o.optString("id")); sb.append(k > 0 ? " · " : "").append(o.optString("n")).append(" ").append(o.optString("v")); }
        title = done.length() > 1 ? "Soldes saisis" : "Solde saisi"; body = sb + "\nLe reste à vivre se recalcule à l'ouverture de Solde.";
      }
      if (err != null) body = err + (body.isEmpty() ? "" : "\n" + body);
      build(c, title, body, 1, true, last.optString("x", ""), last.optString("bt", ""), ids, true);
    } catch (Exception e) { }
  }
  static Notification.Action replyAct(Context c, String id, String name, int rc) {
    Intent i = new Intent(c, ReplyReceiver.class).putExtra("bank", id).putExtra("name", name);
    PendingIntent pi = PendingIntent.getBroadcast(c, rc, i, (android.os.Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0) | PendingIntent.FLAG_UPDATE_CURRENT);
    Notification.Action.Builder b = new Notification.Action.Builder(null, name, pi).addRemoteInput(new android.app.RemoteInput.Builder(KEY).setLabel("Solde " + name + ", en €").build()).setAllowGeneratedReplies(false);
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
    else if (done.isEmpty()) L.add(act(c, "Mettre à jour", "update", 4));
    return L.toArray(new Notification.Action[0]);
  }

  static void build(Context c, String title, String body, int id, boolean action, String x, String bt, java.util.Set<String> done, boolean quiet) {
    NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
    nm.createNotificationChannel(new NotificationChannel(CH, "Reste à vivre", NotificationManager.IMPORTANCE_DEFAULT));
    Intent oi = new Intent(c, MainActivity.class); if (!x.isEmpty()) oi.putExtra("action", x); else if (title.startsWith("🧾")) oi.putExtra("action", "recap");
    PendingIntent open = PendingIntent.getActivity(c, id == 1 ? 0 : 100 + id, oi, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    Notification pub = new Notification.Builder(c, CH).setSmallIcon(R.drawable.ic_notif).setContentTitle("Solde").setContentText(id == WrapReceiver.ID ? "Votre semaine en Bourse est prête." : "Votre reste à vivre du jour est prêt.").build();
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
