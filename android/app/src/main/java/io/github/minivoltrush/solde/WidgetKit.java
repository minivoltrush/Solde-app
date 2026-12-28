package io.github.minivoltrush.solde;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Bundle;
import android.text.TextUtils;
import android.text.TextPaint;
import android.widget.RemoteViews;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.text.NumberFormat;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/* Widgets dessinés : l'app envoie un résumé (setWidgets), chaque widget le dessine dans une image aux couleurs de Solde.
   Titres et comptes boursiers : les cours sont relus sur Yahoo par le téléphone, à chaque mise à jour du widget par Android (30 min)
   et par une alarme douce (WidgetTick : environ toutes les 15 min, téléphone allumé seulement), au plus toutes les 10 minutes en séance,
   toutes les 3 heures la nuit et le week-end. */
public final class WidgetKit {
  static final int RAV = 0, LINE = 1, ACCT = 2, PATRI = 3, NEXT = 4, QUICK = 5, WEEK = 6, CURVE = 7, CURVE_S = 8;
  static final Class<?>[] CLS = { WRav.class, WLine.class, WAcct.class, WPatri.class, null, WQuick.class, WWeek.class, WCurve.class, WCurveSmall.class }; /* 4 : ancien widget « À venir » (WNext), jamais déclaré */
  static final int INK = 0xFF101114, MUT = 0xFF575A63, LINEC = 0xFFE3E4E8, BG = 0xFFFDFDFC, BLUE = 0xFF2236D9, UP = 0xFF0F7A36, DOWN = 0xFFC8261B;

  static SharedPreferences prefs(Context c) { return c.getSharedPreferences("solde_widgets", Context.MODE_PRIVATE); }
  static JSONObject snap(Context c) { try { return new JSONObject(prefs(c).getString("snap", "{}")); } catch (Exception e) { return new JSONObject(); } }
  static void save(Context c, String json) { prefs(c).edit().putString("snap", json).apply(); updateAll(c); }

  static void updateAll(Context c) {
    AppWidgetManager m = AppWidgetManager.getInstance(c);
    for (int t = 0; t < CLS.length; t++) if (CLS[t] != null) for (int id : m.getAppWidgetIds(new ComponentName(c, CLS[t]))) draw(c, m, t, id);
  }
  static void update(Context c, int type, int[] ids) {
    AppWidgetManager m = AppWidgetManager.getInstance(c);
    for (int id : ids) draw(c, m, type, id);
    if (type == LINE || type == ACCT) { schedule(c, false); refreshQuotes(c, false); }
  }

  /* ---------- cours ---------- */
  static final long QT_OPEN = 10 * 60000L, QT_SHUT = 3 * 3600000L;
  static final Object LOCK = new Object(); static boolean busy;
  static void refreshQuotes(Context c, boolean force) {
    final Context ac = c.getApplicationContext();
    if (!Net.ok(ac, "cours") || (!force && !due(ac))) return;
    new Thread(() -> { if (fetchQuotes(ac, 60000L)) new android.os.Handler(android.os.Looper.getMainLooper()).post(() -> updateAll(ac)); }).start();
  }
  /* en séance (lundi au vendredi, 8 h 45 à 22 h 15, heure du téléphone : Paris puis New York jusqu'à sa clôture) : 10 minutes depuis la
     dernière lecture ; sinon 3 heures */
  static boolean due(Context c) {
    java.util.Calendar k = java.util.Calendar.getInstance(); int w = k.get(java.util.Calendar.DAY_OF_WEEK), m = k.get(java.util.Calendar.HOUR_OF_DAY) * 60 + k.get(java.util.Calendar.MINUTE);
    boolean open = w != java.util.Calendar.SATURDAY && w != java.util.Calendar.SUNDAY && m >= 8 * 60 + 45 && m <= 22 * 60 + 15;
    return System.currentTimeMillis() - prefs(c).getLong("qt", 0) >= (open ? QT_OPEN : QT_SHUT);
  }
  static boolean hasQuoteWidgets(Context c) {
    AppWidgetManager m = AppWidgetManager.getInstance(c);
    return m.getAppWidgetIds(new ComponentName(c, WLine.class)).length + m.getAppWidgetIds(new ComponentName(c, WAcct.class)).length > 0;
  }
  /* alarme des cours (WidgetTick) : posée tant qu'un widget « un titre » ou « un compte » existe, retirée sinon. Non réveillante (RTC) et
     inexacte : Android la groupe avec les autres et ne la sonne que téléphone allumé ; aucune permission. fresh : la reposer (démarrage, mise à jour). */
  static void schedule(Context c, boolean fresh) {
    Context ac = c.getApplicationContext(); android.app.AlarmManager am = (android.app.AlarmManager) ac.getSystemService(Context.ALARM_SERVICE); if (am == null) return;
    Intent it = new Intent(ac, WidgetTick.class); PendingIntent was = PendingIntent.getBroadcast(ac, 7, it, PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE);
    if (!hasQuoteWidgets(ac) || !Net.ok(ac, "cours")) { if (was != null) { am.cancel(was); was.cancel(); } return; }
    if (was != null && !fresh) return;
    PendingIntent p = PendingIntent.getBroadcast(ac, 7, it, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    am.setInexactRepeating(android.app.AlarmManager.RTC, System.currentTimeMillis() + android.app.AlarmManager.INTERVAL_FIFTEEN_MINUTES, android.app.AlarmManager.INTERVAL_FIFTEEN_MINUTES, p);
  }
  /* relit les cours des lignes du résumé et les valeurs des comptes boursiers, dans le temps donné ; false si une lecture est déjà en cours */
  static boolean fetchQuotes(Context ac, long budget) {
    synchronized (LOCK) { if (busy) return false; busy = true; }
    long t0 = System.currentTimeMillis();
    try {
      JSONObject s = snap(ac); JSONArray L = s.optJSONArray("lines"); if (L == null) return true;
      JSONObject fx = new JSONObject();
      for (int i = 0; i < L.length(); i++) {
        if (System.currentTimeMillis() - t0 > budget) break;
        JSONObject l = L.getJSONObject(i); if (l.optBoolean("manual")) continue;
        JSONObject q = chart(ac, l.getString("id")); if (q == null) continue;
        l.put("price", q.getDouble("price")); l.put("prev", q.getDouble("prev")); l.put("series", q.getJSONArray("series")); l.put("t", System.currentTimeMillis());
        String cur = l.optString("cur", "EUR");
        if (!"EUR".equals(cur)) { if (!fx.has(cur)) { JSONObject f = chart(ac, cur + "EUR=X"); if (f != null) fx.put(cur, f.getDouble("price")); } if (fx.has(cur)) l.put("fx", fx.getDouble(cur)); }
        l.put("ve", l.getDouble("price") * l.getDouble("qty") * l.optDouble("fx", 1));
      }
      /* valeur des comptes boursiers recalculée avec les nouveaux cours */
      JSONArray A = s.optJSONArray("accts");
      if (A != null) for (int i = 0; i < A.length(); i++) {
        JSONObject a = A.getJSONObject(i); if (!"bourse".equals(a.optString("kind"))) continue;
        double v = a.optDouble("fixed", 0) / 100.0; JSONArray al = a.optJSONArray("lines"); boolean ok = true;
        for (int k = 0; al != null && k < al.length(); k++) { JSONObject x = al.getJSONObject(k); JSONObject l = findLine(L, x.getString("id")); if (l == null) { ok = false; break; } v += x.getDouble("qty") * l.getDouble("price") * l.optDouble("fx", 1); }
        if (ok) a.put("v", Math.round(v * 100));
      }
      prefs(ac).edit().putString("snap", s.toString()).putLong("qt", System.currentTimeMillis()).apply();
    } catch (Exception e) {
    } finally { synchronized (LOCK) { busy = false; } }
    return true;
  }
  static JSONObject findLine(JSONArray L, String id) { for (int i = 0; L != null && i < L.length(); i++) { JSONObject l = L.optJSONObject(i); if (l != null && id.equals(l.optString("id"))) return l; } return null; }
  static JSONObject yahoo(Context c, String sym, String q) throws Exception {
    HttpURLConnection h = Net.ouvrir(c, "https://query1.finance.yahoo.com/v8/finance/chart/" + Uri.encode(sym) + q, "cours");
    h.setConnectTimeout(9000); h.setReadTimeout(9000); h.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/124 Mobile Safari/537.36");
    if (h.getResponseCode() != 200) return null;
    InputStream in = h.getInputStream(); ByteArrayOutputStream bo = new ByteArrayOutputStream(); byte[] b = new byte[8192]; int n; while ((n = in.read(b)) > 0) bo.write(b, 0, n); in.close();
    return new JSONObject(bo.toString("UTF-8")).getJSONObject("chart").getJSONArray("result").getJSONObject(0);
  }
  static JSONObject chart(Context c, String sym) {
    try {
      JSONObject r = yahoo(c, sym, "?range=1mo&interval=1d"); if (r == null) return null;
      JSONArray cl = r.getJSONObject("indicators").getJSONArray("quote").getJSONObject(0).getJSONArray("close"); JSONArray ser = new JSONArray();
      for (int i = 0; i < cl.length(); i++) if (!cl.isNull(i)) ser.put(cl.getDouble(i));
      JSONObject meta = r.getJSONObject("meta");
      double price = meta.optDouble("regularMarketPrice", ser.length() > 0 ? ser.getDouble(ser.length() - 1) : 0);
      /* veille : même règle que E.yahooQuote (src/calc/engine.js) pour que l'app et le widget donnent la même variation du jour.
         La clôture précédente que Yahoo donne pour la séance du jour (ci-dessous) ; à défaut, la dernière clôture d'un jour antérieur
         à la dernière cotation, en jour de la place (gmtoffset) : pas l'avant-dernier point, qui peut manquer ou être doublé par Yahoo. */
      JSONArray ts = r.optJSONArray("timestamp"); long off = meta.optLong("gmtoffset", 0);
      long lastT = meta.optLong("regularMarketTime", ts != null && ts.length() > 0 ? ts.getLong(ts.length() - 1) : 0), rd = Math.floorDiv(lastT + off, 86400L);
      double prev = Double.NaN;
      if (ts != null) for (int k = Math.min(ts.length(), cl.length()) - 1; k >= 0; k--) if (!cl.isNull(k) && Math.floorDiv(ts.getLong(k) + off, 86400L) < rd) { prev = cl.getDouble(k); break; }
      if (Double.isNaN(prev)) prev = meta.optDouble("previousClose", meta.optDouble("chartPreviousClose", price));
      try { JSONObject d = yahoo(c, sym, "?range=1d&interval=1d"); if (d != null) { JSONObject m = d.getJSONObject("meta"); double pc = m.optDouble("previousClose", m.optDouble("chartPreviousClose", Double.NaN)); if (!Double.isNaN(pc) && pc > 0) { prev = pc; price = m.optDouble("regularMarketPrice", price); } } } catch (Exception e) {}
      return new JSONObject().put("price", price).put("prev", prev).put("series", ser);
    } catch (Exception e) { return null; }
  }

  /* ---------- dessin ---------- */
  static float D;
  static final Typeface COND = Typeface.create("sans-serif-condensed", Typeface.BOLD), BODY = Typeface.create("sans-serif", Typeface.NORMAL), BOLD = Typeface.create("sans-serif-medium", Typeface.NORMAL);
  static TextPaint tp(float sp, int col, Typeface tf) { TextPaint p = new TextPaint(Paint.ANTI_ALIAS_FLAG); p.setTextSize(sp * D); p.setColor(col); p.setTypeface(tf); return p; }
  static String fit(String s, TextPaint p, float w) { return TextUtils.ellipsize(s == null ? "" : s, p, Math.max(10, w), TextUtils.TruncateAt.END).toString(); }
  /* un montant n'est jamais coupé par des points de suspension : il rapetisse jusqu'à tenir */
  static String whole(String s, TextPaint p, float w) { while (p.getTextSize() > 13 * D && p.measureText(s) > w) p.setTextSize(p.getTextSize() - D / 2); return s; }
  static String eur(long cents, boolean hide) { if (hide) return "•••• €"; NumberFormat f = NumberFormat.getNumberInstance(Locale.FRANCE); f.setMinimumFractionDigits(2); f.setMaximumFractionDigits(2); return f.format(cents / 100.0).replace(' ', ' ').replace(' ', ' ') + " €"; }
  static String eur0(long cents, boolean hide) { if (hide) return "•••• €"; NumberFormat f = NumberFormat.getNumberInstance(Locale.FRANCE); f.setMaximumFractionDigits(0); return f.format(Math.round(cents / 100.0)).replace(' ', ' ').replace(' ', ' ') + " €"; }
  static String num(double v, int d) { NumberFormat f = NumberFormat.getNumberInstance(Locale.FRANCE); f.setMinimumFractionDigits(d); f.setMaximumFractionDigits(d); return f.format(v).replace(' ', ' ').replace(' ', ' '); }
  static String signed(long c, boolean hide) { return (c >= 0 ? "+" : "−") + eur(Math.abs(c), hide); }
  static int col(String hex, int def) { try { return Color.parseColor(hex); } catch (Exception e) { return def; } }

  static void card(Canvas cv, float w, float h, int fill, boolean border) {
    Paint p = new Paint(Paint.ANTI_ALIAS_FLAG); p.setColor(fill); RectF r = new RectF(D, D, w - D, h - D); cv.drawRoundRect(r, 22 * D, 22 * D, p);
    if (border) { p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(1.2f * D); p.setColor(LINEC); cv.drawRoundRect(r, 22 * D, 22 * D, p); }
  }
  static void spark(Canvas cv, JSONArray s, RectF r, int color, boolean fill) {
    if (s == null || s.length() < 2) return; double mn = Double.MAX_VALUE, mx = -Double.MAX_VALUE;
    for (int i = 0; i < s.length(); i++) { double v = s.optDouble(i); mn = Math.min(mn, v); mx = Math.max(mx, v); }
    if (mx == mn) { mx += 1; mn -= 1; } Path p = new Path();
    for (int i = 0; i < s.length(); i++) { float x = r.left + r.width() * i / (s.length() - 1), y = (float) (r.bottom - (s.optDouble(i) - mn) / (mx - mn) * r.height()); if (i == 0) p.moveTo(x, y); else p.lineTo(x, y); }
    if (fill) { Path f = new Path(p); f.lineTo(r.right, r.bottom + 6 * D); f.lineTo(r.left, r.bottom + 6 * D); f.close(); Paint fp = new Paint(Paint.ANTI_ALIAS_FLAG); fp.setShader(new LinearGradient(0, r.top, 0, r.bottom + 6 * D, (color & 0x00FFFFFF) | 0x33000000, color & 0x00FFFFFF, Shader.TileMode.CLAMP)); cv.drawPath(f, fp); }
    Paint lp = new Paint(Paint.ANTI_ALIAS_FLAG); lp.setStyle(Paint.Style.STROKE); lp.setStrokeWidth(2f * D); lp.setStrokeJoin(Paint.Join.ROUND); lp.setColor(color); cv.drawPath(p, lp);
  }

  static void draw(Context c, AppWidgetManager m, int type, int id) {
    try {
      D = c.getResources().getDisplayMetrics().density;
      Bundle o = m.getAppWidgetOptions(id);
      int wdp = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, type == QUICK ? 70 : 250), hdp = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, type == QUICK ? 70 : 110);
      if (wdp < 40) wdp = 110; if (hdp < 40) hdp = 110;
      wdp = Math.min(wdp, 520); hdp = Math.min(hdp, 420);
      int W = Math.round(wdp * D), H = Math.round(hdp * D);
      Bitmap bm = Bitmap.createBitmap(W, H, Bitmap.Config.ARGB_8888); Canvas cv = new Canvas(bm);
      JSONObject s = snap(c); boolean hide = s.optBoolean("hide");
      String action = "";
      switch (type) {
        case RAV: drawRav(cv, W, H, s, hide); break;
        case LINE: action = drawLine(c, cv, W, H, s, hide, id); break;
        case ACCT: action = drawAcct(c, cv, W, H, s, hide, id); break;
        case PATRI: drawPatri(cv, W, H, s, hide); action = "patri"; break;
        case WEEK: drawWeek(cv, W, H, s, hide, System.currentTimeMillis()); action = "week"; break;
        case CURVE: case CURVE_S: drawCurve(cv, W, H, s, hide, System.currentTimeMillis()); break;
        default: drawQuick(cv, W, H, s.optBoolean("card")); action = s.optBoolean("card") ? "achat" : "update";
      }
      RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_canvas);
      v.setImageViewBitmap(R.id.wimg, bm);
      Intent i = new Intent(c, MainActivity.class).setData(Uri.parse("solde://w/" + id)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
      if (!action.isEmpty()) i.putExtra("action", action);
      v.setOnClickPendingIntent(R.id.wroot, PendingIntent.getActivity(c, 1000 + id, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
      m.updateAppWidget(id, v);
    } catch (Exception e) { }
  }

  static final String CUT = "Cours de Bourse coupés"; /* l'accès à Internet est coupé (Net) : aucun cours, plutôt qu'un ancien */
  static void empty(Canvas cv, float w, float h, String msg) { card(cv, w, h, BG, true); TextPaint t = tp(13, MUT, BODY); cv.drawText(fit(msg, t, w - 28 * D), 14 * D, h / 2 + 5 * D, t); }

  /* « Reste à vivre » : le montant prend la hauteur qu'il a ; très bas, il est seul ; haut, chaque jour du cycle a sa case, pleine une fois passée */
  static void drawRav(Canvas cv, int W, int H, JSONObject s, boolean hide) {
    JSONObject r = s.optJSONObject("rav"); card(cv, W, H, BLUE, false);
    if (r == null) { TextPaint t = tp(13, 0xFFDCE0FF, BODY); cv.drawText("Ouvrez Solde", 16 * D, H / 2f, t); return; }
    double prog = r.optDouble("prog", -1); int left = r.optInt("days"); boolean wide = W > 230 * D, bar = prog >= 0 && H >= 78 * D, tall = H > 150 * D; float pad = (H < 78 * D ? 11 : 15) * D;
    long v = r.optLong("v"); String amt = eur(v, hide), pd = r.isNull("perDay") ? "" : hide ? "•• € par jour" : "≈ " + eur0(r.optLong("perDay"), false) + " par jour";
    TextPaint lab = tp(12.5f, 0xFFDCE0FF, BODY), sub = tp(13, Color.WHITE, BOLD), sr = tp(12, 0xFFDCE0FF, BODY); sub.setTextAlign(Paint.Align.RIGHT); sr.setTextAlign(Paint.Align.RIGHT);
    float rw = wide && !pd.isEmpty() ? sub.measureText(pd) + 10 * D : 0; boolean cd = s.optBoolean("card"); /* carte à débit différé : jusqu'au débit, pas jusqu'à la paie */ String full = (cd ? "Reste à vivre jusqu'au " : "Reste à vivre · paie le ") + r.optString("pay"); if (lab.measureText(full) > W - 2 * pad - rw) full = "Reste à vivre";
    cv.drawText(fit(full, lab, W - 2 * pad - rw), pad, pad + 10 * D, lab); if (rw > 0) cv.drawText(pd, W - pad, pad + 10 * D, sub);
    float foot = tall ? 62 * D : bar ? 15 * D : 0, room = H - 2 * pad - 14 * D - foot; TextPaint bn = tp(Math.max(18, Math.min(tall ? 72 : 46, room / D * 1.22f)), v < 0 ? 0xFFFFB4AC : Color.WHITE, COND);
    String jj = "J-" + left; float jw = wide && !tall ? sr.measureText(jj) + 10 * D : 0; while (bn.getTextSize() > 16 * D && bn.measureText(amt) > W - 2 * pad - jw) bn.setTextSize(bn.getTextSize() - D);
    float yb = pad + 15 * D + bn.getTextSize() * 0.82f; cv.drawText(amt, pad, yb, bn); if (jw > 0) cv.drawText(jj, W - pad, yb, sr);
    if (!bar) return; Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
    int n = tall && prog < 1 ? (int) Math.round(left / (1 - prog)) : 0;
    if (n < 5 || n > 62) { float y = H - pad - 3 * D; p.setColor(0x40FFFFFF); cv.drawRoundRect(new RectF(pad, y, W - pad, y + 6 * D), 3 * D, 3 * D, p); p.setColor(Color.WHITE); cv.drawRoundRect(new RectF(pad, y, pad + (W - 2 * pad) * (float) prog, y + 6 * D), 3 * D, 3 * D, p); return; }
    float b = H - pad - 14 * D, gap = 2 * D, cw = (W - 2 * pad - (n - 1) * gap) / n, h = Math.min(b - yb - 14 * D, 54 * D);
    for (int k = 0; k < n; k++) { float x = pad + k * (cw + gap); p.setColor(k < n - left ? Color.WHITE : 0x47FFFFFF); cv.drawRoundRect(new RectF(x, b - h, x + cw, b), 2 * D, 2 * D, p); }
    TextPaint ft = tp(12, 0xFFDCE0FF, BODY); cv.drawText(cd ? left > 1 ? "encore " + left + " jours" : "dernier jour" : left > 1 ? left + " jours avant la paie" : "paie demain", pad, H - pad + 2 * D, ft);
  }

  /* « À dépenser cette semaine » : l'app a calculé la suite des montants (weekSnap, src/ui/android/widgets.js) ; ici on prend l'étape en cours.
     Une case par jour : bleu = dépensé, bleu pâle = achat prévu (carte à débit différé), rouge = au-delà du montant du jour, pointillés = à venir. Quand la hauteur le permet, les cases deviennent
     des colonnes, à l'échelle du montant de chaque jour, avec ce qui a été dépensé ou ce qui est prévu au-dessus. */
  static void drawWeek(Canvas cv, int W, int H, JSONObject s, boolean hide, long now) {
    JSONObject k = s.optJSONObject("week"), e = null; JSONArray tl = k == null ? null : k.optJSONArray("tl");
    if (tl == null) { empty(cv, W, H, s.has("rav") ? "Montant par jour non réglé dans Solde" : "Ouvrez Solde"); return; }
    if (now >= k.optLong("end")) { empty(cv, W, H, "Ouvrez Solde"); return; }
    for (int i = 0; i < tl.length(); i++) { JSONObject x = tl.optJSONObject(i); if (x != null && x.optLong("at") <= now) e = x; }
    if (e == null) { empty(cv, W, H, "Ouvrez Solde"); return; }
    card(cv, W, H, BG, true); float pad = 14 * D; long v = e.optLong("v"); int w = e.optInt("w"); JSONObject wk = k.optJSONArray("wk").optJSONObject(w), nx = e.optJSONObject("nx"); JSONArray c = wk.optJSONArray("c");
    boolean tall = H > 104 * D, wide = W > 220 * D; float nw = 0;
    if (nx != null && wide) {
      java.util.Calendar a = java.util.Calendar.getInstance(), b = java.util.Calendar.getInstance(); a.setTimeInMillis(now); b.setTimeInMillis(nx.optLong("at"));
      int gap = (int) Math.round((mid(b) - mid(a)) / 86400000.0); String when = gap <= 0 ? " à " + b.get(java.util.Calendar.HOUR_OF_DAY) + " h" : gap == 1 ? " demain" : " dans " + gap + " jours";
      boolean plus = nx.has("cr"); long nv = nx.optLong(plus ? "cr" : "v"); /* le montant qui s'ajoute, ou le chiffre qui s'affichera ce jour-là (weekSnap) */
      TextPaint q = tp(12, MUT, BODY), g = tp(12, plus ? UP : nv < 0 ? DOWN : INK, BOLD); String cr = (plus ? "+" : nv < 0 ? "−" : "") + eur(Math.abs(nv), hide); float ww = q.measureText(when); nw = ww + g.measureText(cr) + 8 * D;
      cv.drawText(when, W - pad - ww, pad + 10 * D, q); cv.drawText(cr, W - pad - ww - g.measureText(cr), pad + 10 * D, g);
    }
    TextPaint lab = tp(12, MUT, BODY); String full = v < 0 ? "Budget de la semaine dépassé" : "À dépenser cette semaine"; float room = W - 2 * pad - nw;
    cv.drawText(fit(lab.measureText(full) <= room ? full : v < 0 ? "Budget dépassé" : "Cette semaine", lab, room), pad, pad + 10 * D, lab);
    boolean bar = H > 80 * D; float foot = tall ? 46 * D : bar ? 12 * D : 0, size = Math.min(H > 250 * D ? 76 : H > 160 * D ? 62 : 44, Math.max(20, (H - 2 * pad - 14 * D - foot) / D * 0.95f)); TextPaint bn = tp(size, v < 0 ? DOWN : INK, COND);
    while (bn.getTextSize() > 18 * D && bn.measureText(eur(Math.abs(v), hide)) > W - 2 * pad) bn.setTextSize(bn.getTextSize() - D);
    float yb = pad + 16 * D + bn.getTextSize() * 0.86f; cv.drawText(eur(Math.abs(v), hide), pad, yb, bn);
    if (!bar) return;
    float gp = 4 * D, cw = (W - 2 * pad - 6 * gp) / 7, lb = tall ? H - pad - 23 * D : H - pad + 3 * D, free = lb - yb - 15 * D; boolean col = tall && free >= 30 * D, tag = col && !hide && free >= 50 * D && cw >= 24 * D;
    float bh = col ? free - (tag ? 13 * D : 0) : tall ? 10 * D : 6 * D; Paint p = new Paint(Paint.ANTI_ALIAS_FLAG); long cap = 0, top = 1; for (int i = 0; i < 7; i++) cap = Math.max(cap, 2 * c.optJSONArray(i).optLong(0));
    for (int i = 0; i < 7; i++) top = Math.max(top, Math.max(c.optJSONArray(i).optLong(0), Math.min(cap, Math.max(c.optJSONArray(i).optLong(1), c.optJSONArray(i).optLong(2)))));
    long mon = k.optLong("mon") + (w == 1 ? 7 * 86400000L : 0); int today = (int) Math.floor((now - mon + 3600000L) / 86400000.0); String[] ld = { "L", "M", "M", "J", "V", "S", "D" };
    for (int i = 0; i < 7; i++) {
      JSONArray d = c.optJSONArray(i); long cr = d.optLong(0), sp = d.optLong(1); boolean plan = sp == 0 && d.optLong(2) > 0; if (plan) sp = d.optLong(2); float x = pad + i * (cw + gp), hc = col ? Math.max(5 * D, bh * cr / top) : bh, hs = col ? bh * Math.min(sp, cap) / top : 0, h = Math.max(hc, hs);
      RectF r = new RectF(x + .6f * D, lb - h + .6f * D, x + cw - .6f * D, lb - .6f * D); boolean fut = i > today && (sp == 0 || plan); int blue = plan ? 0x662236D9 : BLUE, red = plan ? 0x66C8261B : DOWN;
      if (sp > 0) { Path clip = new Path(); clip.addRoundRect(r, 3 * D, 3 * D, Path.Direction.CW); cv.save(); cv.clipPath(clip); p.setStyle(Paint.Style.FILL); p.setColor(blue);
        if (col) { cv.drawRect(r.left, lb - Math.min(hc, hs), r.right, lb, p); if (sp > cr) { p.setColor(red); cv.drawRect(r.left, lb - hs, r.right, lb - hc, p); } }
        else { float xb = r.left + r.width() * Math.min(cr, sp) / Math.max(cr, sp); cv.drawRect(r.left, r.top, xb, r.bottom, p); if (sp > cr) { p.setColor(red); cv.drawRect(xb, r.top, r.right, r.bottom, p); } } cv.restore(); }
      p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(1.2f * D); p.setColor(0xFFC9CBD2); p.setPathEffect(fut ? new android.graphics.DashPathEffect(new float[]{ 3 * D, 2.5f * D }, 0) : null); cv.drawRoundRect(r, 3 * D, 3 * D, p); p.setPathEffect(null);
      if (tag && (sp > 0 || fut && cr > 0)) { TextPaint l = tp(10, sp > cr ? DOWN : sp > 0 ? INK : 0xFF8A8D96, sp > 0 ? BOLD : BODY); l.setTextAlign(Paint.Align.CENTER); cv.drawText(eur0(sp > 0 ? sp : cr, false), x + cw / 2, lb - h - 4 * D, l); }
      if (tall) { TextPaint l = tp(10, i == today ? INK : 0xFF8A8D96, i == today ? BOLD : BODY); l.setTextAlign(Paint.Align.CENTER); cv.drawText(ld[i], x + cw / 2, lb + 11 * D, l); }
    }
    if (tall) {
      TextPaint t = tp(11.5f, MUT, BODY); String old = now - k.optLong("svT") > 36 * 3600000L ? (s.optBoolean("card") ? "achats du " : "soldes du ") + k.optString("sv") : ""; float ow = old.isEmpty() ? 0 : t.measureText(old) + 8 * D;
      String sub = eur(wk.optLong("sp"), hide) + " dépensés sur " + eur(wk.optLong("bud"), hide); if (t.measureText(sub) > W - 2 * pad - ow) { sub = eur0(wk.optLong("sp"), hide) + " sur " + eur0(wk.optLong("bud"), hide); if (t.measureText(sub) > W - 2 * pad - ow) ow = 0; }
      cv.drawText(fit(sub, t, W - 2 * pad - ow), pad, H - pad + 3 * D, t); if (ow > 0) { t.setTextAlign(Paint.Align.RIGHT); cv.drawText(old, W - pad, H - pad + 3 * D, t); }
    }
  }
  static long mid(java.util.Calendar k) { java.util.Calendar m = (java.util.Calendar) k.clone(); m.set(java.util.Calendar.HOUR_OF_DAY, 0); m.set(java.util.Calendar.MINUTE, 0); m.set(java.util.Calendar.SECOND, 0); m.set(java.util.Calendar.MILLISECOND, 0); return m.getTimeInMillis(); }

  static JSONObject pick(Context c, JSONArray arr, int id) {
    if (arr == null || arr.length() == 0) return null; String k = prefs(c).getString("w" + id, "");
    for (int i = 0; i < arr.length(); i++) { JSONObject x = arr.optJSONObject(i); if (x != null && k.equals(x.optString("id"))) return x; }
    return arr.optJSONObject(0);
  }

  static String drawLine(Context ctx, Canvas cv, int W, int H, JSONObject s, boolean hide, int id) {
    if (!Net.ok(ctx, "cours")) { empty(cv, W, H, CUT); return "invest"; }
    JSONObject l = pick(ctx, s.optJSONArray("lines"), id); if (l == null) { empty(cv, W, H, "Aucun titre dans Solde"); return "invest"; }
    card(cv, W, H, BG, true); float pad = 14 * D; int ec = col(l.optString("col"), MUT);
    Paint dot = new Paint(Paint.ANTI_ALIAS_FLAG); dot.setColor(ec); cv.drawRoundRect(new RectF(pad, pad, pad + 4 * D, pad + 14 * D), 2 * D, 2 * D, dot);
    TextPaint nm = tp(13, INK, BOLD); cv.drawText(fit(l.optString("name"), nm, W - 2 * pad - 10 * D), pad + 10 * D, pad + 11 * D, nm);
    TextPaint mt = tp(11, MUT, BODY); cv.drawText(fit(l.optString("env") + (l.optString("bank").isEmpty() ? "" : " · " + l.optString("bank")), mt, W - 2 * pad), pad + 10 * D, pad + 26 * D, mt);
    double price = l.optDouble("price"), prev = l.optDouble("prev", price), ch = prev != 0 ? (price / prev - 1) * 100 : 0; String cur = l.optString("cur", "EUR");
    float big = Math.min(30, (H - 90 * D) / D + 18); TextPaint bp = tp(Math.max(20, big), INK, COND);
    String amt = whole(num(price, 2) + ("EUR".equals(cur) ? " €" : " " + cur), bp, W - 2 * pad); cv.drawText(amt, pad, pad + 32 * D + bp.getTextSize() * 0.95f, bp);
    float y2 = pad + 32 * D + bp.getTextSize() * 0.95f + 16 * D, top = y2 + 10 * D; boolean aside = W > 260 * D && H < 150 * D; /* large et bas : la courbe passe à droite */
    TextPaint cp = tp(12, ch >= 0 ? UP : DOWN, BOLD); String day = (ch >= 0 ? "+" : "−") + num(Math.abs(ch), 2) + " % jour"; cv.drawText(day, pad, y2, cp);
    if (!l.isNull("ce") && !l.isNull("ve")) { long g = Math.round((l.optDouble("ve") - l.optDouble("ce")) * 100); TextPaint gp = tp(12, g >= 0 ? UP : DOWN, BODY); if (!aside) gp.setTextAlign(Paint.Align.RIGHT); cv.drawText(signed(g, hide), aside ? pad + cp.measureText(day) + 8 * D : W - pad, y2, gp); }
    if (aside) spark(cv, l.optJSONArray("series"), new RectF(W * .56f, pad + 32 * D, W - pad, H - pad - 4 * D), ch >= 0 ? UP : DOWN, true);
    else if (H - pad - 4 * D - top > 16 * D) spark(cv, l.optJSONArray("series"), new RectF(pad, top, W - pad, H - pad - 4 * D), ch >= 0 ? UP : DOWN, true);
    return "line:" + l.optString("id");
  }

  /* un compte : son nom, sa valeur, son gain, la courbe du mois. Sans courbe (un livret), la valeur prend la place, posée en bas, avec la part du plafond déjà remplie. */
  static String drawAcct(Context ctx, Canvas cv, int W, int H, JSONObject s, boolean hide, int id) {
    if (prefs(ctx).getString("w" + id, "").startsWith("b:") && !Net.ok(ctx, "cours")) { empty(cv, W, H, CUT); return "invest"; } /* un compte de Bourse */
    JSONObject a = pick(ctx, s.optJSONArray("accts"), id); if (a == null) { empty(cv, W, H, "Aucun compte dans Solde"); return ""; }
    card(cv, W, H, BG, true); float pad = 14 * D; int ec = col(a.optString("col"), MUT); String extra = a.optString("extra"); float head = (extra.isEmpty() ? 16 : 30) * D;
    Paint bar = new Paint(Paint.ANTI_ALIAS_FLAG); bar.setColor(ec); cv.drawRoundRect(new RectF(pad, pad, pad + 4 * D, pad + head), 2 * D, 2 * D, bar);
    TextPaint nm = tp(13.5f, INK, BOLD); cv.drawText(fit(a.optString("name"), nm, W - 2 * pad - 10 * D), pad + 12 * D, pad + 12 * D, nm);
    TextPaint ex = tp(11.5f, MUT, BODY); cv.drawText(fit(extra, ex, W - 2 * pad - 12 * D), pad + 12 * D, pad + 28 * D, ex);
    JSONArray sum = H > 100 * D ? monthOf(a, s.optJSONArray("lines")) : null; double fill = a.optDouble("fill", -1); boolean gain = !a.isNull("b"), low = sum == null && H > 100 * D, aside = sum != null && W > 260 * D && H < 165 * D, gauge = low && fill >= 0;
    float under = gain ? 22 * D : gauge ? 20 * D : 4 * D; TextPaint bp = tp(low ? Math.min(64, (H - 2 * pad - head - under - 4 * D) / D * .95f) : Math.min(36, Math.max(22, (H - 70 * D) / D * 0.5f)), INK, COND);
    long v = a.optLong("v"); String amt = whole(eur(v, hide), bp, aside ? W * 0.52f - pad - 8 * D : W - 2 * pad);
    float yb = low ? H - pad - under : pad + head + 10 * D + bp.getTextSize() * 0.9f; cv.drawText(amt, pad, yb, bp);
    if (gauge) { RectF g = new RectF(pad, H - pad - 7 * D, W - pad, H - pad); bar.setColor(0xFFE3E4E8); cv.drawRoundRect(g, 3.5f * D, 3.5f * D, bar); g.right = g.left + Math.max(7 * D, g.width() * (float) Math.min(1, fill)); bar.setColor(ec); cv.drawRoundRect(g, 3.5f * D, 3.5f * D, bar); }
    if (gain) { long g = v - a.optLong("b"); double pc = a.optLong("b") != 0 ? (double) g / a.optLong("b") * 100 : 0; TextPaint gp = tp(12.5f, g >= 0 ? UP : DOWN, BOLD); cv.drawText(signed(g, hide) + " · " + (pc >= 0 ? "+" : "−") + num(Math.abs(pc), 1) + " %", pad, yb + 18 * D, gp); }
    if (sum != null) { boolean up = sum.optDouble(sum.length() - 1) >= sum.optDouble(0); float left = aside ? W * 0.52f : pad, top = aside ? pad + 36 * D : yb + 30 * D; if (H - pad - 6 * D - top > 16 * D) spark(cv, sum, new RectF(left, top, W - pad, H - pad - 6 * D), up ? UP : DOWN, true); }
    return a.optString("id").startsWith("s:") ? "savings" : "invest";
  }

  /* la valeur du compte sur un mois : somme des cours de chaque ligne × quantité ; null sans ligne cotée ou s'il manque des cours */
  static JSONArray monthOf(JSONObject a, JSONArray L) {
    JSONArray al = a.optJSONArray("lines"); if (al == null || al.length() == 0) return null; int n = Integer.MAX_VALUE;
    for (int k = 0; k < al.length(); k++) { JSONObject l = findLine(L, al.optJSONObject(k).optString("id")); JSONArray sr = l == null ? null : l.optJSONArray("series"); n = Math.min(n, sr == null ? 0 : sr.length()); }
    if (n < 2) return null; JSONArray sum = new JSONArray();
    try { for (int i = 0; i < n; i++) { double t = 0; for (int k = 0; k < al.length(); k++) { JSONObject x = al.getJSONObject(k), l = findLine(L, x.getString("id")); JSONArray sr = l.getJSONArray("series"); t += sr.getDouble(sr.length() - n + i) * x.getDouble("qty") * l.optDouble("fx", 1); } sum.put(t); } } catch (Exception e) { return null; }
    return sum;
  }

  /* patrimoine : de la mise en page la plus aérée à la plus serrée, on prend la première où chaque famille a sa ligne et son montant,
     sinon la première où toutes tiennent sur deux colonnes, avec leur part seule */
  static void drawPatri(Canvas cv, int W, int H, JSONObject s, boolean hide) {
    JSONObject p = s.optJSONObject("patri"); if (p == null) { empty(cv, W, H, "Ouvrez Solde"); return; }
    card(cv, W, H, BG, true); float pad = 14 * D, bw = W - 2 * pad; JSONArray parts = p.optJSONArray("parts"); long tot = Math.max(1, p.optLong("v")); int n = parts == null ? 0 : parts.length();
    String amt = eur0(p.optLong("v"), hide); TextPaint lab = tp(12, MUT, BODY), bp = tp(46, INK, COND); whole(amt, bp, bw); float full = bp.getTextSize() / D, lw = lab.measureText("Patrimoine");
    float[][] L = { { 46, 14, 12, 18, 8 }, { 36, 14, 12, 12, 8 }, { 26, 0, 9, 10, 6 } }; /* montant, place du libellé (0 : sur la même ligne), écart, bande, écart */
    int k = -1; boolean two = W > 230 * D; for (int pass = 0; pass < 2 && k < 0; pass++) for (int i = 0; i < 3 && k < 0; i++) { float fr = left(L[i], full, H, pad), rows = pass == 0 ? n : (n + 1) / 2; if ((pass == 0 || two) && fr >= rows * (pass == 0 ? 18 : 17) * D) k = i; }
    if (k < 0) k = 2; float[] q = L[k]; boolean line = q[1] == 0; int rows = left(q, full, H, pad) >= n * 18 * D || !two ? n : (n + 1) / 2;
    /* la mise en page serrée rend au montant la hauteur que les lignes ne prennent pas */
    float size = Math.min(q[0], full); if (line) size = Math.min(Math.min(36, full), size + Math.max(0, left(q, full, H, pad) - rows * 20 * D) / D); bp.setTextSize(size * D); if (line) whole(amt, bp, bw - lw - 12 * D);
    float yb = pad + q[1] * D + bp.getTextSize() * (line ? .8f : .9f); cv.drawText(amt, pad, yb, bp); if (line) { lab.setTextAlign(Paint.Align.RIGHT); cv.drawText("Patrimoine", W - pad, yb, lab); } else cv.drawText("Patrimoine", pad, pad + 10 * D, lab);
    if (n == 0) return; float th = q[3] * D, by = yb + q[2] * D, x = pad; Paint pp = new Paint(Paint.ANTI_ALIAS_FLAG);
    cv.save(); Path clip = new Path(); clip.addRoundRect(new RectF(pad, by, W - pad, by + th), Math.min(6 * D, th / 2), Math.min(6 * D, th / 2), Path.Direction.CW); cv.clipPath(clip);
    for (int i = 0; i < n; i++) { JSONObject o = parts.optJSONObject(i); float pw = bw * o.optLong("v") / tot; pp.setColor(col(o.optString("c"), MUT)); cv.drawRect(x, by, x + pw - (i < n - 1 ? 2 * D : 0), by + th, pp); x += pw; }
    cv.restore();
    float y0 = by + th + q[4] * D, free = H - pad - y0; boolean one = rows == n && n * 18 * D <= free + D; int cols = rows == n ? 1 : 2; float rh = Math.max(17 * D, Math.min(46 * D, free / rows)), cw = bw / cols, ts = one && rh > 24 * D ? 13 : 11.5f;
    TextPaint lt = tp(ts, INK, BODY), lv = tp(ts, MUT, BODY), lm = tp(ts, INK, BOLD); lv.setTextAlign(Paint.Align.RIGHT); lm.setTextAlign(Paint.Align.RIGHT);
    for (int i = 0; i < n; i++) { int cI = i % cols; float yy = y0 + i / cols * rh + rh / 2 + ts * D * .36f; if (yy > H - pad + 3 * D) break; float x0 = pad + cI * cw; JSONObject o = parts.optJSONObject(i);
      pp.setColor(col(o.optString("c"), MUT)); cv.drawRoundRect(new RectF(x0, yy - 8 * D, x0 + 8 * D, yy), 2 * D, 2 * D, pp);
      float xr = x0 + cw - (cI == cols - 1 ? 0 : 14 * D), used = 38 * D; cv.drawText(hide ? "••" : Math.round(o.optLong("v") * 100.0 / tot) + " %", xr, yy, lv);
      if (one && !hide && W > 200 * D) { String m = eur0(o.optLong("v"), false); cv.drawText(m, xr - used, yy, lm); used += lm.measureText(m) + 8 * D; }
      cv.drawText(fit(o.optString("l"), lt, cw - used - 22 * D), x0 + 13 * D, yy, lt); }
  }
  /* la hauteur qui reste aux lignes, une fois posés le libellé, le montant et la bande */
  static float left(float[] q, float full, int H, float pad) { return H - 2 * pad - (q[1] + Math.min(q[0], full) * (q[1] == 0 ? .8f : .9f) + q[2] + q[3] + q[4]) * D; }

  /* « La courbe » : le solde de chaque jour jusqu'à la veille de la paie, plein jusqu'à aujourd'hui, hachuré ensuite ; les points viennent de
     l'app (curveSnap, src/ui/android/widgets.js), ici seul « aujourd'hui » avance. Même dessin du petit au grand, selon la place. */
  static void drawCurve(Canvas cv, int W, int H, JSONObject s, boolean hide, long now) {
    JSONObject k = s.optJSONObject("curve"), r = s.optJSONObject("rav"); JSONArray p = k == null ? null : k.optJSONArray("p");
    card(cv, W, H, BLUE, false);
    if (p == null || p.length() < 2 || r == null || now >= k.optLong("end")) { TextPaint t = tp(13, 0xFFDCE0FF, BODY); cv.drawText("Ouvrez Solde", 16 * D, H / 2f, t); return; }
    float pad = 14 * D; boolean wide = W > 230 * D, tall = H > 120 * D, side = H < 96 * D;
    int n = p.length(), low = Math.max(0, Math.min(n - 1, k.optInt("low"))), today = (int) Math.max(0, Math.min(n - 1, Math.floor((now - k.optLong("x0") + 3600000L) / 86400000.0)));
    long rest = r.optLong("v"); int days = (int) Math.max(0, Math.ceil((k.optLong("end") - now) / 86400000.0));
    /* en tête : le reste à vivre ; en large, le montant par jour et les jours qui restent */
    cv.drawText("Reste à vivre", pad, pad + 9 * D, tp(12, 0xFFDCE0FF, BODY));
    String amt = wide ? eur(rest, hide) : eur0(rest, hide), day = !wide || side || r.isNull("perDay") ? "" : hide ? "•• €" : eur(r.optLong("perDay"), false), when = s.optBoolean("card") ? "par jour, jusqu'au " + r.optString("pay") : "par jour · paie dans " + days + " j"; TextPaint big = tp(side ? 24 : wide ? (tall ? 36 : 30) : 28, rest < 0 ? 0xFFFFC2BA : Color.WHITE, COND);
    TextPaint pd = tp(21, Color.WHITE, COND), sub = tp(11.5f, 0xFFDCE0FF, BODY); pd.setTextAlign(Paint.Align.RIGHT); sub.setTextAlign(Paint.Align.RIGHT);
    /* le montant et le bloc de droite ne se touchent jamais : le texte de droite se raccourcit d'abord, le montant ensuite */
    if (!day.isEmpty()) for (String x : new String[]{ s.optBoolean("card") ? "par jour" : "par jour · J-" + days, "par jour" }) if (big.measureText(amt) + sub.measureText(when) > W - 2 * pad - 12 * D) when = x;
    float rw = day.isEmpty() ? 0 : Math.max(pd.measureText(day), sub.measureText(when)) + 12 * D, room = side ? W * 0.46f - pad : W - 2 * pad - rw; while (big.getTextSize() > 15 * D && big.measureText(amt) > room) big.setTextSize(big.getTextSize() - D);
    float yb = pad + 12 * D + big.getTextSize() * 0.86f; cv.drawText(amt, pad, yb, big);
    if (!day.isEmpty()) { cv.drawText(day, W - pad, pad + 15 * D, pd); cv.drawText(when, W - pad, pad + 31 * D, sub); }
    /* la courbe : à droite du montant si le widget est très bas, sinon dessous ; l'échelle part de zéro (ou du plus bas sous zéro) */
    float left = side ? W * 0.48f : pad, right = W - pad, top = side ? pad : yb + 10 * D, bot = H - pad - (wide && tall ? 15 * D : 0); if (bot - top < 12 * D) return;
    float w = right - left, hh = bot - top; Path line = new Path(); float[] ys = new float[n], e = steps(p, new RectF(left, top, right, bot), line, ys); float first = e[0]; double lo = e[1], hi = e[2];
    if (first < 0) return; Path area = new Path(line); area.lineTo(right, bot); area.lineTo(first, bot); area.close();
    float cut = left + w * (today + 1) / n; Paint a = new Paint(Paint.ANTI_ALIAS_FLAG);
    cv.save(); cv.clipRect(left, top - D, cut, bot); a.setColor(0x38FFFFFF); cv.drawPath(area, a); cv.restore();
    cv.save(); cv.clipPath(area); cv.clipRect(cut, top, right, bot); a.setStyle(Paint.Style.STROKE); a.setStrokeWidth(2 * D); a.setColor(0x38FFFFFF);
    for (float x = cut - hh; x < right; x += 6.5f * D) cv.drawLine(x, bot, x + hh, top, a); cv.restore();
    a.setStrokeWidth(2.2f * D); a.setStrokeJoin(Paint.Join.MITER); a.setColor(Color.WHITE); cv.drawPath(line, a);
    a.setStrokeWidth(1.2f * D); a.setColor(0x8CFFFFFF); a.setPathEffect(new android.graphics.DashPathEffect(new float[]{ 2 * D, 3 * D }, 0)); cv.drawLine(cut, top, cut, bot, a);
    if (lo < 0) { float z = (float) (bot + lo / (hi - lo) * hh); cv.drawLine(left, z, right, z, a); }
    a.setPathEffect(null);
    if (p.isNull(low)) return;
    double lv = p.optDouble(low); float lx = left + w * (low + 0.5f) / n, ly = (float) (bot - (lv - lo) / (hi - lo) * hh);
    a.setStyle(Paint.Style.FILL); a.setColor(BLUE); cv.drawCircle(lx, ly, 4.5f * D, a); a.setStyle(Paint.Style.STROKE); a.setStrokeWidth(2.4f * D); a.setColor(k.optLong("lv") < 0 ? 0xFFFFC2BA : Color.WHITE); cv.drawCircle(lx, ly, 4.5f * D, a);
    if (wide && tall) {
      String lt = hide ? "" : eur0(k.optLong("lv"), false); boolean on = tagLow(cv, "au plus bas, " + k.optString("ld"), lt, ys, new RectF(left, top, right, bot), lx, ly, cut, pad + big.measureText(amt) + 8 * D, yb + 5 * D, W - pad - rw, pad + 42 * D);
      TextPaint ax = tp(10.5f, 0xC8FFFFFF, BODY); cv.drawText(k.optString("from"), left, H - pad + 2 * D, ax); ax.setTextAlign(Paint.Align.RIGHT); if (!on) ax.setColor(Color.WHITE);
      cv.drawText(on ? (s.optBoolean("card") ? "" : "veille de paie, ") + k.optString("to") : "au plus bas " + (hide ? "" : lt + " ") + "le " + k.optString("ld"), right, H - pad + 2 * D, ax);
    }
  }
  /* Les marches de la courbe dans le cadre r, une par jour de p (null : pas de donnée) ; l'échelle part de zéro, ou du plus bas sous zéro. Remplit
     le trait et la hauteur de chaque jour (NaN sans donnée) ; rend { abscisse du premier jour connu, −1 s'il n'y en a pas ; bas et haut de l'échelle }.
     Aussi pour la courbe du volet (Volet.curve). */
  static float[] steps(JSONArray p, RectF r, Path line, float[] ys) {
    int n = p.length(); double lo = 0, hi = 1; for (int i = 0; i < n; i++) if (!p.isNull(i)) { double v = p.optDouble(i); lo = Math.min(lo, v); hi = Math.max(hi, v); }
    hi = hi * 1.06 + 1; float first = -1; java.util.Arrays.fill(ys, Float.NaN);
    for (int i = 0; i < n; i++) {
      if (p.isNull(i)) continue; float x = r.left + r.width() * i / n, y = ys[i] = (float) (r.bottom - (p.optDouble(i) - lo) / (hi - lo) * r.height());
      if (first < 0) { line.moveTo(x, y); first = x; } else line.lineTo(x, y); line.lineTo(r.left + r.width() * (i + 1) / n, y);
    }
    return new float[]{ first, (float) lo, (float) hi };
  }

  /* L'étiquette du point bas, sur deux lignes : la place libre la plus proche de lui, dans le ciel au-dessus de la courbe ; sinon dans l'aire, sur un
     fond bleu. Ni la courbe, ni l'en-tête (montant à gauche jusqu'à xl et yl, par jour à droite depuis xr et jusqu'à yr) ne la touchent.
     ys : la hauteur de chaque jour, NaN sans donnée ; r : le cadre de la courbe. Rend false si rien ne convient : le texte va sous la courbe. */
  static boolean tagLow(Canvas cv, String a, String b, float[] ys, RectF r, float lx, float ly, float cut, float xl, float yl, float xr, float yr) {
    TextPaint ta = tp(11, 0xF2FFFFFF, BODY), tb = tp(18, Color.WHITE, COND); ta.setTextAlign(Paint.Align.CENTER); tb.setTextAlign(Paint.Align.CENTER);
    int n = ys.length; float tw = Math.max(ta.measureText(a), tb.measureText(b)), th = (b.isEmpty() ? 9 : 26) * D, best = Float.MAX_VALUE, bx = 0, by = 0; boolean plate = false;
    for (float x = r.left; x <= r.right - tw + 1; x += 2 * D) {
      float up = r.bottom, dn = r.top, c = x + tw / 2; for (int i = 0; i < n; i++) if (!Float.isNaN(ys[i]) && r.left + r.width() * (i + 1) / n > x - 6 * D && r.left + r.width() * i / n < x + tw + 6 * D) { up = Math.min(up, ys[i]); dn = Math.max(dn, ys[i]); }
      boolean near = Math.abs(c - lx) < tw / 2 + 10 * D, crosses = cut > x - 4 * D && cut < x + tw + 4 * D; float roof = Math.max(x < xl ? yl : 0, x + tw > xr ? yr : r.top - 30 * D), side = Math.abs(c - lx) + (crosses ? 30 * D : 0);
      float y = Math.min(up - 8 * D, near ? ly - 13 * D : ly), d = side + 1.3f * (ly - y); if (y - th >= Math.max(roof, 14 * D) && d < best) { best = d; bx = c; by = y; plate = crosses; }
      y = Math.max(dn + 9 * D, near ? ly + 12 * D : 0) + th; d = side + 1.3f * Math.abs(y - th - ly) + 40 * D; if (y <= r.bottom - 5 * D && d < best) { best = d; bx = c; by = y; plate = true; }
    }
    if (best == Float.MAX_VALUE) return false;
    if (plate) { Paint p = new Paint(Paint.ANTI_ALIAS_FLAG); p.setColor(BLUE); cv.drawRoundRect(new RectF(bx - tw / 2 - 5 * D, by - th - 4 * D, bx + tw / 2 + 5 * D, by + 4 * D), 6 * D, 6 * D, p); }
    cv.drawText(a, bx, b.isEmpty() ? by : by - 17 * D, ta); if (!b.isEmpty()) cv.drawText(b, bx, by, tb); return true;
  }

  /* passée et pas encore pointée : jour de l'échéance avant aujourd'hui (recalculé même sans ouvrir l'app) */
  static void drawQuick(Canvas cv, int W, int H, boolean card) {
    float sz = Math.min(W, H); float ox = (W - sz) / 2, oy = (H - sz) / 2; Paint p = new Paint(Paint.ANTI_ALIAS_FLAG); p.setColor(INK); cv.drawRoundRect(new RectF(ox + 3 * D, oy + 3 * D, ox + sz - 3 * D, oy + sz - 3 * D), sz * 0.26f, sz * 0.26f, p);
    p.setColor(Color.WHITE); p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(sz * 0.06f); p.setStrokeCap(Paint.Cap.ROUND);
    float cx = ox + sz / 2, cy = oy + sz * 0.42f, r = sz * 0.17f; TextPaint t = tp(Math.max(9, sz / D * 0.12f), Color.WHITE, BOLD); t.setTextAlign(Paint.Align.CENTER); cv.drawText(card ? "Achat" : "Soldes", cx, oy + sz * 0.82f, t);
    if (card) { cv.drawLine(cx - r, cy, cx + r, cy, p); cv.drawLine(cx, cy - r, cx, cy + r, p); return; }
    RectF arc = new RectF(cx - r, cy - r, cx + r, cy + r); cv.drawArc(arc, -60, 290, false, p);
    Path head = new Path(); float hx = (float) (cx + r * Math.cos(Math.toRadians(-60))), hy = (float) (cy + r * Math.sin(Math.toRadians(-60))); head.moveTo(hx - sz * 0.09f, hy - sz * 0.02f); head.lineTo(hx, hy); head.lineTo(hx - sz * 0.02f, hy + sz * 0.09f); cv.drawPath(head, p);
  }
}
