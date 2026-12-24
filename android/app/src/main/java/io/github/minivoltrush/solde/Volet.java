package io.github.minivoltrush.solde;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.widget.RemoteViews;
import java.time.LocalDate;
import java.time.ZoneId;
import org.json.JSONArray;
import org.json.JSONObject;

/* Le reste à vivre dans le volet (Réglages › Notifications, coupé au départ) : une notification silencieuse et permanente, sans service et sans
   autre permission que celle des notifications. Les nombres du jour viennent du plan des 60 jours (Notifs, « plan » : v, q, u) et la courbe du
   résumé des widgets (WidgetKit, « curve ») : rien n'est calculé ici, seul le jour avance. Redessinée quand l'app change quelque chose
   (setVolet, src/ui/android/volet.js), chaque nuit (alarme non réveillante, NotifReceiver) et au démarrage du téléphone (BootReceiver).
   Balayée, elle revient le lendemain, ou dès qu'un nombre change. */
final class Volet {
  static final String CH = "volet", KEY = "volet", SEEN = "voletVu"; static final int ID = 4, RC = 9;

  static void set(Context c, String json) { Notifs.prefs(c).edit().putString(KEY, json).apply(); sync(c, false); }
  static JSONObject conf(Context c) { try { return new JSONObject(Notifs.prefs(c).getString(KEY, "{}")); } catch (Exception e) { return new JSONObject(); } }

  /* pose, met à jour ou retire la notification ; force : la reposer même si rien n'a changé (le téléphone vient de démarrer) */
  static void sync(Context c, boolean force) {
    SharedPreferences p = Notifs.prefs(c); JSONObject o = conf(c); boolean on = o.optBoolean("on");
    NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
    alarm(c, on);
    if (!on) { if (p.contains(SEEN)) { nm.cancel(ID); p.edit().remove(SEEN).apply(); } return; }
    JSONObject day = day(p.getString("plan", "[]"), LocalDate.now().toString()), k = WidgetKit.snap(c).optJSONObject("curve"); boolean late = p.getString("replies", "[]").length() > 2;
    /* même contenu : la laisser tranquille, qu'elle soit là ou balayée */
    String seen = LocalDate.now() + "|" + o + "|" + (day == null ? "" : day.optLong("v") + "|" + day.opt("q") + "|" + day.optString("u")) + "|" + k + "|" + late;
    if (!force && seen.equals(p.getString(SEEN, null)) || !nm.areNotificationsEnabled()) return;
    NotificationChannel ch = new NotificationChannel(CH, "Toujours dans le volet", NotificationManager.IMPORTANCE_LOW); ch.setShowBadge(false); ch.setDescription("Le reste à vivre, sans son"); nm.createNotificationChannel(ch);
    try { nm.notify(ID, build(c, o, day, k, late, System.currentTimeMillis())); p.edit().putString(SEEN, seen).apply(); } catch (SecurityException e) { }
  }

  /* Un réglage d'Android, pas de l'app : l'écran verrouillé montre-t-il tout le contenu des notifications ? Sinon il affiche la version publique,
     sans montant. Vrai aussi quand le réglage ne se lit pas : la page prévient alors plutôt que de promettre. */
  static boolean lockShows(Context c) {
    try { android.content.ContentResolver r = c.getContentResolver(); return android.provider.Settings.Secure.getInt(r, "lock_screen_show_notifications", 1) != 0 && android.provider.Settings.Secure.getInt(r, "lock_screen_allow_private_notifications", 1) != 0; } catch (Exception e) { return true; }
  }

  /* l'entrée du plan pour ce jour, null au-delà des 60 jours */
  static JSONObject day(String plan, String iso) {
    try { JSONArray a = new JSONArray(plan); for (int i = 0; i < a.length(); i++) if (iso.equals(a.getJSONObject(i).optString("d")) && a.getJSONObject(i).has("v")) return a.getJSONObject(i); } catch (Exception e) { }
    return null;
  }

  /* une minute après minuit, au réveil suivant du téléphone (RTC, inexacte : aucune permission) ; reposée à chaque passage */
  static void alarm(Context c, boolean on) {
    AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE); if (am == null) return;
    PendingIntent pi = PendingIntent.getBroadcast(c, RC, new Intent(c, NotifReceiver.class).setAction("volet"), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    if (on) am.set(AlarmManager.RTC, LocalDate.now().plusDays(1).atStartOfDay(ZoneId.systemDefault()).toInstant().toEpochMilli() + 60000, pi); else am.cancel(pi);
  }

  static Notification build(Context c, JSONObject o, JSONObject day, JSONObject k, boolean late, long now) {
    boolean hide = o.optBoolean("hide"), card = o.optBoolean("card"); String title = "Reste à vivre", text = "Ouvrez Solde pour l'actualiser.", amt = "", to = "", per = "";
    if (day != null) {
      amt = WidgetKit.eur0(day.optLong("v"), hide); to = "jusqu'au " + day.optString("u"); per = day.isNull("q") ? "" : WidgetKit.eur0(day.optLong("q"), hide) + " par jour";
      title = amt; text = per.isEmpty() ? to : to + ", " + per; /* repliée : deux lignes courtes, rien n'est coupé */
    }
    PendingIntent open = PendingIntent.getActivity(c, 100 + ID, new Intent(c, MainActivity.class), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    Notification pub = new Notification.Builder(c, CH).setSmallIcon(R.drawable.ic_notif).setColor(WidgetKit.BLUE).setContentTitle("Reste à vivre").setContentText("Montants masqués").setShowWhen(false).build();
    Notification.Builder b = new Notification.Builder(c, CH).setSmallIcon(R.drawable.ic_notif).setColor(WidgetKit.BLUE)
      .setContentTitle(title).setContentText(text).setSubText(late ? "saisie à compter, ouvrez Solde" : o.optString("sv")).setShowWhen(false)
      .setOngoing(true).setOnlyAlertOnce(true).setLocalOnly(true).setGroup(CH).setCategory(Notification.CATEGORY_STATUS).setContentIntent(open)
      .setVisibility(Notification.VISIBILITY_PRIVATE).setPublicVersion(pub);
    if (card) b.setActions(Notifs.act(c, "Noter un achat", "achat", 40)); else b.setActions(Notifs.act(c, "Mettre à jour", "update", 41), Notifs.act(c, "Noter une dépense", "depense", 42));
    /* dépliée : le montant en grand et la courbe ; sans courbe (paie passée depuis la dernière ouverture), la forme simple d'Android suffit */
    Bitmap[] g = day == null ? null : curve(k, now, c.getResources().getDisplayMetrics().density);
    if (g != null) {
      RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.volet); v.setTextViewText(R.id.vl_amt, amt); v.setTextViewText(R.id.vl_to, to); v.setTextViewText(R.id.vl_per, per);
      if (per.isEmpty()) v.setViewVisibility(R.id.vl_per, android.view.View.GONE);
      v.setImageViewBitmap(R.id.vl_area, g[0]); v.setImageViewBitmap(R.id.vl_line, g[1]); b.setStyle(new Notification.DecoratedCustomViewStyle()).setCustomBigContentView(v);
    }
    return b.build();
  }

  /* La courbe en deux calques superposés : l'aire, pleine jusqu'à aujourd'hui, hachurée ensuite ; le trait, en blanc, teinté par la mise en page
     (encre, ou clair quand le volet est sombre). null sans courbe, ou si le cycle qu'elle montre est fini. */
  static Bitmap[] curve(JSONObject k, long now, float d) {
    JSONArray p = k == null ? null : k.optJSONArray("p"); if (p == null || p.length() < 2 || now >= k.optLong("end") || now < k.optLong("x0")) return null;
    /* le volet laisse environ 300 dp à cette place depuis Android 12, 360 avant : l'image s'y adapte sans se déformer */
    int W = Math.round((android.os.Build.VERSION.SDK_INT >= 31 ? 300 : 360) * d), H = Math.round(76 * d), n = p.length(); float s = 2.2f * d; RectF r = new RectF(s / 2, 5.6f * d, W - s / 2, H);
    Path line = new Path(); float[] ys = new float[n]; float first = WidgetKit.steps(p, r, line, ys)[0]; if (first < 0) return null;
    int at = (int) Math.min(n - 1, Math.floor((now - k.optLong("x0") + 3600000L) / 86400000.0)); float cut = r.left + r.width() * (at + 1) / n;
    Bitmap A = Bitmap.createBitmap(W, H, Bitmap.Config.ARGB_8888), L = Bitmap.createBitmap(W, H, Bitmap.Config.ARGB_8888); Canvas ca = new Canvas(A), cl = new Canvas(L);
    Path area = new Path(line), box = new Path(); area.lineTo(r.right, H); area.lineTo(first, H); area.close();
    box.addRoundRect(new RectF(0, -20 * d, W, H), 10 * d, 10 * d, Path.Direction.CW); ca.clipPath(box);
    Paint a = new Paint(Paint.ANTI_ALIAS_FLAG); a.setColor(WidgetKit.BLUE); ca.drawPath(area, a);
    ca.save(); ca.clipPath(area); ca.clipRect(cut, 0, W, H); a.setStyle(Paint.Style.STROKE); a.setStrokeWidth(1.6f * d); a.setColor(0x60FFFFFF); for (float x = cut - H; x < W; x += 8 * d) ca.drawLine(x, H, x + H, 0, a); ca.restore();
    a.setColor(Color.WHITE); a.setStrokeWidth(s); a.setStrokeJoin(Paint.Join.MITER); cl.drawPath(line, a);
    if (at < n - 1 && !Float.isNaN(ys[at])) { /* aujourd'hui */
      Paint x = new Paint(Paint.ANTI_ALIAS_FLAG); x.setXfermode(new android.graphics.PorterDuffXfermode(android.graphics.PorterDuff.Mode.CLEAR)); cl.drawCircle(cut, ys[at], 4.4f * d, x); cl.drawCircle(cut, ys[at], 4.4f * d, a);
      a.setStyle(Paint.Style.FILL); ca.drawCircle(cut, ys[at], 4.4f * d, a);
    }
    return new Bitmap[]{ A, L };
  }
}
