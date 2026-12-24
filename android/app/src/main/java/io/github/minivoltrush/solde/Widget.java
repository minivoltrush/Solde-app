package io.github.minivoltrush.solde;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;
import java.time.LocalDate;
import org.json.JSONArray;
import org.json.JSONObject;

/* Widget : le montant par jour du jour, lu dans le plan préparé par l'app. */
public class Widget extends AppWidgetProvider {
  @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { refresh(c); }

  @Override public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, android.os.Bundle o) { refresh(c); }

  static final int[] ROWS = { R.id.o2, R.id.o3, R.id.o4, R.id.o5, R.id.o6 };

  /* Nombre d'opérations secondaires selon la hauteur : 2 à 110 dp, une de plus tous les 22 dp */
  static int rowsFor(AppWidgetManager m, int id) {
    android.os.Bundle o = m.getAppWidgetOptions(id);
    int h = Math.max(o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 110), o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 110));
    if (h < 100) return 0;
    return Math.max(0, Math.min(ROWS.length, 2 + (h - 110) / 22));
  }

  static void refresh(Context c) {
    AppWidgetManager m = AppWidgetManager.getInstance(c);
    JSONObject day = null;
    try {
      JSONArray a = new JSONArray(Notifs.prefs(c).getString("plan", "[]"));
      String today = LocalDate.now().toString();
      for (int i = 0; i < a.length(); i++) if (today.equals(a.getJSONObject(i).getString("d"))) { day = a.getJSONObject(i); break; }
    } catch (Exception e) { }
    for (int id : m.getAppWidgetIds(new ComponentName(c, Widget.class))) {
      RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);
      v.setTextViewText(R.id.amount, "Ouvrez Solde"); v.setTextViewText(R.id.pay, "");
      v.setTextViewText(R.id.d1, ""); v.setTextViewText(R.id.l1, "Rien de prévu"); v.setTextViewText(R.id.a1, "");
      for (int r : ROWS) v.setViewVisibility(r, android.view.View.GONE);
      try {
        if (day != null) {
          v.setTextViewText(R.id.amount, day.optString("w", ""));
          v.setTextViewText(R.id.pay, day.optString("p", ""));
          JSONArray n = day.optJSONArray("n");
          if (n != null && n.length() > 0) {
            JSONObject f = n.getJSONObject(0);
            boolean late = f.optInt("p") == 1;
            v.setTextViewText(R.id.d1, (late ? "À pointer · " : "Prochain · ") + f.getString("d"));
            v.setTextColor(R.id.d1, late ? 0xFFC8261B : 0xFF575A63);
            v.setTextViewText(R.id.l1, f.getString("l"));
            v.setTextViewText(R.id.a1, f.getString("a"));
            v.setTextColor(R.id.a1, f.getInt("c") > 0 ? 0xFF0F7A36 : 0xFFC8261B);
            int rows = rowsFor(m, id);
            for (int k = 1; k < n.length() && k <= rows; k++) {
              JSONObject x = n.getJSONObject(k);
              String ds = x.getString("d") + (x.optInt("p") == 1 ? " · à pointer" : ""); android.text.SpannableString sp = new android.text.SpannableString(ds + "  " + x.getString("l") + "  " + x.getString("a"));
              if (x.optInt("p") == 1) sp.setSpan(new android.text.style.ForegroundColorSpan(0xFFC8261B), 0, ds.length(), 0);
              v.setTextViewText(ROWS[k - 1], sp);
              v.setViewVisibility(ROWS[k - 1], android.view.View.VISIBLE);
            }
          }
        }
      } catch (Exception e) { }
      v.setOnClickPendingIntent(R.id.root, PendingIntent.getActivity(c, 3, new Intent(c, MainActivity.class), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
      m.updateAppWidget(id, v);
    }
    // petit widget
    RemoteViews s = new RemoteViews(c.getPackageName(), R.layout.widget_small);
    String w = "Ouvrez Solde", sub = "";
    try {
      JSONArray a = new JSONArray(Notifs.prefs(c).getString("plan", "[]"));
      String today = LocalDate.now().toString();
      for (int i = 0; i < a.length(); i++) { JSONObject o = a.getJSONObject(i); if (today.equals(o.getString("d"))) { w = o.optString("w", w); String p = o.optString("p", "paie"); sub = p.startsWith("débit") ? p : "jusqu'à la " + p; break; } }
    } catch (Exception e) { }
    s.setTextViewText(R.id.samount, w); s.setTextViewText(R.id.ssub, sub);
    s.setOnClickPendingIntent(R.id.sroot, PendingIntent.getActivity(c, 5, new Intent(c, MainActivity.class), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
    m.updateAppWidget(new ComponentName(c, WidgetSmall.class), s);
  }
}
