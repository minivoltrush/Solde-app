package io.github.minivoltrush.solde;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import org.json.JSONArray;
import org.json.JSONObject;

/* Choix du titre ou du compte affiché par un widget, à sa pose sur l'écran d'accueil */
public class WidgetConfig extends Activity {
  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    final int id = getIntent().getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID);
    setResult(RESULT_CANCELED, new Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id));
    if (id == AppWidgetManager.INVALID_APPWIDGET_ID) { finish(); return; }
    AppWidgetManager m = AppWidgetManager.getInstance(this);
    ComponentName cn = m.getAppWidgetInfo(id) != null ? m.getAppWidgetInfo(id).provider : null;
    final boolean line = cn != null && cn.getClassName().endsWith("WLine");
    JSONObject s = WidgetKit.snap(this); JSONArray arr = s.optJSONArray(line ? "lines" : "accts");
    float d = getResources().getDisplayMetrics().density;
    LinearLayout col = new LinearLayout(this); col.setOrientation(LinearLayout.VERTICAL); col.setPadding((int) (18 * d), (int) (28 * d), (int) (18 * d), (int) (18 * d)); col.setBackgroundColor(0xFFFDFDFC);
    TextView t = new TextView(this); t.setText(line ? "Quel titre afficher ?" : "Quel compte afficher ?"); t.setTextSize(22); t.setTypeface(Typeface.create("sans-serif-condensed", Typeface.BOLD)); t.setTextColor(0xFF101114); col.addView(t);
    TextView sub = new TextView(this); sub.setText("Le widget se met à jour avec l'app, et ses cours toutes les 30 minutes environ."); sub.setTextColor(0xFF575A63); sub.setTextSize(13); sub.setPadding(0, (int) (4 * d), 0, (int) (12 * d)); col.addView(sub);
    if (arr == null || arr.length() == 0) { TextView e = new TextView(this); e.setText("Ouvrez Solde une fois, puis reposez le widget."); e.setTextColor(0xFF101114); col.addView(e); }
    for (int i = 0; arr != null && i < arr.length(); i++) {
      final JSONObject x = arr.optJSONObject(i); if (x == null) continue;
      LinearLayout row = new LinearLayout(this); row.setOrientation(LinearLayout.HORIZONTAL); row.setGravity(Gravity.CENTER_VERTICAL); row.setPadding((int) (12 * d), (int) (12 * d), (int) (12 * d), (int) (12 * d));
      GradientDrawable bg = new GradientDrawable(); bg.setColor(Color.WHITE); bg.setCornerRadius(14 * d); bg.setStroke((int) (1.5f * d), 0xFFE3E4E8); row.setBackground(bg);
      View bar = new View(this); GradientDrawable bd = new GradientDrawable(); bd.setColor(WidgetKit.col(x.optString("col"), 0xFF575A63)); bd.setCornerRadius(2 * d); bar.setBackground(bd); row.addView(bar, new LinearLayout.LayoutParams((int) (4 * d), (int) (30 * d)));
      LinearLayout txt = new LinearLayout(this); txt.setOrientation(LinearLayout.VERTICAL); txt.setPadding((int) (12 * d), 0, 0, 0);
      TextView n = new TextView(this); n.setText(x.optString("name")); n.setTextColor(0xFF101114); n.setTextSize(15); n.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL)); n.setMaxLines(1); n.setEllipsize(android.text.TextUtils.TruncateAt.END); txt.addView(n);
      TextView m2 = new TextView(this); m2.setText(line ? x.optString("env") + (x.optString("bank").isEmpty() ? "" : " · " + x.optString("bank")) : x.optString("extra")); m2.setTextColor(0xFF575A63); m2.setTextSize(12); txt.addView(m2);
      row.addView(txt, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1));
      LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT); lp.topMargin = (int) (8 * d);
      row.setOnClickListener(v -> {
        WidgetKit.prefs(this).edit().putString("w" + id, x.optString("id")).apply();
        WidgetKit.update(this, line ? WidgetKit.LINE : WidgetKit.ACCT, new int[]{ id });
        setResult(RESULT_OK, new Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id)); finish();
      });
      col.addView(row, lp);
    }
    ScrollView sv = new ScrollView(this); sv.setBackgroundColor(0xFFFDFDFC); sv.addView(col); setContentView(sv);
  }
}
