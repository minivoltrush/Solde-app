package io.github.minivoltrush.solde;

import android.app.Activity;
import android.graphics.Color;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

/* BETA : ZebraDex ouvert dans l'app. La personne se connecte elle-même ; Solde ne voit pas le mot de passe
   et ne lit que les montants affichés sur la page, au moment où elle appuie sur « Importer ». */
public class ZebraActivity extends Activity {
  static final String START = "https://zebradex.fr/collection_overview", CARDS = "https://zebradex.fr/collection_cards", SEALED = "https://zebradex.fr/collection_sealed", STATS = "https://zebradex.fr/stats";
  private boolean pendingCards = false;
  private WebView w;

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b); if (!Net.ok(this, "zebra")) { finish(); return; } Net.note(this, "zebra");
    float d = getResources().getDisplayMetrics().density;
    LinearLayout root = new LinearLayout(this); root.setOrientation(LinearLayout.VERTICAL); root.setBackgroundColor(Color.parseColor("#FDFDFC"));
    root.setFitsSystemWindows(true);
    LinearLayout bar = new LinearLayout(this); bar.setGravity(Gravity.CENTER_VERTICAL); bar.setPadding((int) (14 * d), (int) (8 * d), (int) (10 * d), (int) (8 * d));
    TextView t = new TextView(this); t.setText("ZebraDex · connectez-vous, puis ouvrez votre collection"); t.setTextColor(Color.parseColor("#575A63")); t.setTextSize(12.5f);
    bar.addView(t, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1));
    Button close = new Button(this); close.setText("Fermer"); close.setAllCaps(false); close.setOnClickListener(v -> finish());
    Button go = new Button(this); go.setText("Importer"); go.setAllCaps(false); go.setTextColor(Color.WHITE); go.setBackgroundColor(Color.parseColor("#101114"));
    bar.addView(close); bar.addView(go);
    w = new WebView(this);
    WebSettings s = w.getSettings(); s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true);
    CookieManager.getInstance().setAcceptCookie(true); CookieManager.getInstance().setAcceptThirdPartyCookies(w, true);
    w.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return false; }
      @Override public void onPageFinished(WebView v, String url) {
        if (!pendingCards) return; pendingCards = false;
        v.postDelayed(() -> v.evaluateJavascript(MainActivity.zbJs(ZebraActivity.this), res -> { MainActivity.zbResult(res); String nx = next(url); if (nx == null) finish(); else { pendingCards = true; v.loadUrl(nx); } }), 3500);
      }
    });
    go.setOnClickListener(v -> w.evaluateJavascript(MainActivity.zbJs(this), res -> { MainActivity.zbResult(res); String nx = next(w.getUrl()); if (nx == null) finish(); else { pendingCards = true; t.setText("Lecture de vos cartes et scellés…"); w.loadUrl(nx); } }));
    root.addView(bar, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));
    root.addView(w, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1));
    setContentView(root);
    w.loadUrl(START);
  }
  /* Page suivante à lire : aperçu → cartes → scellés */
  static String next(String url) { if (url == null) return CARDS; if (url.contains("/stats")) return null; if (url.contains("collection_sealed")) return STATS; if (url.contains("collection_cards")) return SEALED; return CARDS; }
  @Override protected void onPause() { super.onPause(); CookieManager.getInstance().flush(); }
  @Override public void onBackPressed() { if (w.canGoBack()) w.goBack(); else super.onBackPressed(); }
}
