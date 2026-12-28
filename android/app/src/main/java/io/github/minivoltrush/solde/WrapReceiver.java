package io.github.minivoltrush.solde;
import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.TemporalAdjusters;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/* Notification « Votre semaine en Bourse », le vendredi vers 18 h 05, après la clôture de Paris. Les lignes et leurs quantités viennent du
   résumé des widgets (wk : wrapSnap, src/ui/bourse/semaine.js) ; les cours sont relus ici. Même calcul que E.bourseWeek
   (src/calc/bourse-semaine.js) quand la semaine n'a aucun ordre : gain = Σ q · (cours · change − clôture d'avant lundi · son change),
   rapporté à la valeur d'avant lundi. Un ordre depuis lundi ou un cours illisible : la notification ne donne aucun chiffre. Rien si le
   récap de la semaine a déjà été ouvert. Non exportée : seule l'alarme de l'app la déclenche ; alarme inexacte (setWindow), aucune permission. */
public class WrapReceiver extends BroadcastReceiver {
  static final int RC = 8, ID = 3;
  static java.time.Clock clock = java.time.Clock.systemDefaultZone(); /* l'horloge, remplacée par le banc d'essai */

  static PendingIntent pi(Context c) { return PendingIntent.getBroadcast(c, RC, new Intent(c, WrapReceiver.class), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT); }
  static long monday() { return LocalDate.now(clock).with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)).toEpochDay(); }

  /* posée au démarrage et à chaque résumé envoyé par l'app ; vendredi 18 h 05, ou tout de suite le vendredi soir si elle n'a pas encore sonné */
  static void schedule(Context c) {
    Context ac = c.getApplicationContext(); AlarmManager am = (AlarmManager) ac.getSystemService(Context.ALARM_SERVICE); if (am == null) return;
    PendingIntent p = pi(ac); am.cancel(p);
    JSONObject wk = WidgetKit.snap(ac).optJSONObject("wk"); JSONArray L = wk == null ? null : wk.optJSONArray("lines");
    if (wk == null || !wk.optBoolean("on") || L == null || L.length() == 0) return;
    LocalDateTime now = LocalDateTime.now(clock), at = LocalDate.now(clock).with(TemporalAdjusters.nextOrSame(DayOfWeek.FRIDAY)).atTime(18, 5);
    if (!at.isAfter(now)) at = now.getHour() < 22 && Notifs.prefs(ac).getLong("wrapMon", -1) < monday() ? now.plusMinutes(1) : at.plusWeeks(1);
    am.setWindow(AlarmManager.RTC_WAKEUP, at.atZone(clock.getZone()).toInstant().toEpochMilli(), 15 * 60000L, p);
  }

  @Override public void onReceive(Context c, Intent i) {
    final Context ac = c.getApplicationContext(); final PendingResult pr = goAsync();
    new Thread(() -> { try { fire(ac); } catch (Exception e) { } finally { schedule(ac); pr.finish(); } }).start();
  }

  static void fire(Context c) throws Exception {
    JSONObject wk = WidgetKit.snap(c).optJSONObject("wk"); if (wk == null || !wk.optBoolean("on") || !Net.ok(c, "cours")) return;
    DayOfWeek dw = LocalDate.now(clock).getDayOfWeek(); long mon = monday(); if ((dw != DayOfWeek.FRIDAY && dw != DayOfWeek.SATURDAY) || Notifs.prefs(c).getLong("wrapMon", -1) >= mon) return;
    Notifs.prefs(c).edit().putLong("wrapMon", mon).apply();
    if (wk.optLong("seen", -1) >= mon) return;
    JSONArray L = wk.optJSONArray("lines"); if (L == null || L.length() == 0) return;
    String body = "Le récap de votre semaine est prêt. Touchez pour le voir.";
    if (wk.optLong("last", -1) < mon) {
      double g = 0, base = 0, best = 0; String lead = ""; boolean ok = true; Map<String, double[]> fx = new HashMap<>();
      for (int k = 0; k < L.length(); k++) {
        JSONObject l = L.getJSONObject(k); double[] p = closes(c, l.getString("id"), mon); if (p == null) { ok = false; break; }
        double f0 = 1, f1 = 1; String fp = l.optString("fp", "");
        if (!fp.isEmpty()) { double[] f = fx.get(fp); if (f == null) { f = closes(c, fp, mon); if (f == null) { ok = false; break; } fx.put(fp, f); } double fk = l.optDouble("fk", 1); f0 = f[0] * fk; f1 = f[1] * fk; }
        double q = l.getDouble("q"), d = q * (p[1] * f1 - p[0] * f0);
        g += d; base += q * p[0] * f0;
        if (lead.isEmpty() || Math.abs(d) > Math.abs(best)) { best = d; lead = l.optString("name", l.getString("id")); }
      }
      if (ok && base > 0) {
        long cents = Math.round(g * 100); double pct = Math.round(g / base * 1000) / 10.0;
        String pc = (pct > 0 ? "+" : pct < 0 ? "−" : "") + WidgetKit.num(Math.abs(pct), 1) + " %";
        body = pc + (wk.optBoolean("hid") ? "" : " · " + (cents == 0 ? WidgetKit.eur(0, false) : WidgetKit.signed(cents, false)));
        if (L.length() > 1 && best != 0) body += ". " + (best > 0 ? "En tête : " : "Le plus lourd : ") + lead;
        body += ". Touchez pour le récap.";
      }
    }
    Notifs.show(c, "Votre semaine en Bourse", body, ID, false, "wrap", "");
  }

  /* la clôture du dernier jour de cotation avant lundi (jour de la place) et le dernier cours ; null si illisible */
  static double[] closes(Context c, String sym, long mon) {
    try {
      JSONObject r = WidgetKit.yahoo(c, sym, "?range=1mo&interval=1d"); if (r == null) return null;
      JSONArray ts = r.getJSONArray("timestamp"), cl = r.getJSONObject("indicators").getJSONArray("quote").getJSONObject(0).getJSONArray("close");
      JSONObject meta = r.getJSONObject("meta"); long off = meta.optLong("gmtoffset", 0);
      double ref = Double.NaN, last = Double.NaN;
      for (int k = 0; k < Math.min(ts.length(), cl.length()); k++) {
        if (cl.isNull(k)) continue; double v = cl.getDouble(k); last = v;
        if (Math.floorDiv(ts.getLong(k) + off, 86400L) < mon) ref = v;
      }
      double now = meta.optDouble("regularMarketPrice", last);
      return Double.isNaN(ref) || Double.isNaN(now) || ref <= 0 ? null : new double[] { ref, now };
    } catch (Exception e) { return null; }
  }
}
