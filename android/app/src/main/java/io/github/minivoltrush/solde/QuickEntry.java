package io.github.minivoltrush.solde;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.text.InputType;
import android.text.method.DigitsKeyListener;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/* Saisie rapide : une carte posée par-dessus l'app en cours (celle de la banque, le plus souvent), qu'on voit encore derrière.
   Ouverte par la tuile du volet (QuickTile) ou un raccourci de l'icône (« Saisir LCL »). Un champ par banque ; les soldes tapés rejoignent
   la file de la notification (ReplyReceiver.push) et sont enregistrés à l'ouverture suivante de Solde, comme une mise à jour.
   Les comptes viennent de l'app (MainActivity.Bridge.setQuick) ; les soldes d'avant sont masqués si l'app masque ses montants ou se verrouille.
   Carte à débit différé (card dans setQuick) : la même carte note un achat, un montant et le lieu si l'on veut. */
public class QuickEntry extends Activity {
  static final int INK = 0xFF101114, GREY = 0xFF575A63, GREY2 = 0xFF8A8D96, LINE = 0xFFE3E4E8, BLUE = 0xFF2236D9, RED = 0xFFC8261B, BG = 0xFFFDFDFC;
  private final List<String[]> banks = new ArrayList<>();
  private final List<EditText> fields = new ArrayList<>();
  private final List<TextView> errs = new ArrayList<>();
  private TextView msg;
  private EditText place; /* le lieu d'un achat ; null quand on saisit des soldes */

  private int dp(float v) { return Math.round(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics())); }
  private TextView text(String s, float sp, int color, boolean bold) { TextView t = new TextView(this); t.setText(s); t.setTextSize(sp); t.setTextColor(color); if (bold) t.setTypeface(Typeface.create("sans-serif-medium", Typeface.BOLD)); return t; }

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    boolean hid = false, card0 = false;
    try {
      JSONObject q = new JSONObject(Notifs.prefs(this).getString("quick", "{}"));
      hid = q.optBoolean("hid", false); card0 = q.has("card");
      if (card0) banks.add(new String[]{ "card", "", "" });
      JSONArray a = q.optJSONArray("banks");
      for (int k = 0; !card0 && a != null && k < a.length(); k++) { JSONObject o = a.getJSONObject(k); banks.add(new String[]{ o.getString("id"), o.getString("n"), o.has("b") ? String.valueOf(o.getLong("b")) : "" }); }
    } catch (Exception e) { }
    if (banks.isEmpty()) { Toast.makeText(this, "Ouvrez Solde une fois pour préparer la saisie rapide.", Toast.LENGTH_LONG).show(); finish(); return; }

    final boolean buy = card0;
    /* fond : l'app de dessous reste visible, légèrement assombrie ; toucher en dehors de la carte ferme */
    FrameLayout root = new FrameLayout(this);
    root.setBackgroundColor(0x4D101114);
    root.setOnClickListener(v -> finish());
    LinearLayout card = new LinearLayout(this);
    card.setOrientation(LinearLayout.VERTICAL);
    card.setClickable(true);
    GradientDrawable cbg = new GradientDrawable(); cbg.setColor(BG); float r = dp(28); cbg.setCornerRadii(new float[]{ r, r, r, r, 0, 0, 0, 0 });
    card.setBackground(cbg); card.setElevation(dp(12));
    card.setPadding(dp(20), dp(10), dp(20), dp(14));
    FrameLayout.LayoutParams clp = new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM);
    root.addView(card, clp);

    View grip = new View(this); GradientDrawable gbg = new GradientDrawable(); gbg.setColor(0xFFD9DBE1); gbg.setCornerRadius(dp(2)); grip.setBackground(gbg);
    LinearLayout.LayoutParams glp = new LinearLayout.LayoutParams(dp(36), dp(4)); glp.gravity = Gravity.CENTER_HORIZONTAL; glp.bottomMargin = dp(12); card.addView(grip, glp);

    LinearLayout top = new LinearLayout(this); top.setGravity(Gravity.CENTER_VERTICAL);
    TextView title = text(buy ? "Noter un achat" : "Mettre à jour", 20, INK, true);
    top.addView(title, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
    TextView close = text("Fermer", 14, INK, true); close.setPaintFlags(close.getPaintFlags() | android.graphics.Paint.UNDERLINE_TEXT_FLAG); close.setPadding(dp(8), dp(10), 0, dp(10)); close.setOnClickListener(v -> finish());
    top.addView(close); card.addView(top);
    TextView sub = text(buy ? "Compté dans vos dépenses du quotidien, aujourd'hui." : "Recopiez le solde affiché par votre banque.", 13, GREY, false); sub.setPadding(0, 0, 0, dp(6)); card.addView(sub);

    String focus = getIntent().getStringExtra("bank");
    int fk = 0;
    for (int k = 0; k < banks.size(); k++) {
      String[] bk = banks.get(k);
      if (bk[0].equals(focus)) fk = k;
      LinearLayout hd = new LinearLayout(this); hd.setPadding(0, dp(10), 0, 0);
      hd.addView(text(bk[1], 14, INK, true), new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
      if (!hid && !bk[2].isEmpty()) hd.addView(text("avant " + Notifs.eur(Long.parseLong(bk[2])), 13, GREY2, false));
      if (!buy) card.addView(hd);
      LinearLayout in = new LinearLayout(this); in.setGravity(Gravity.CENTER_VERTICAL);
      EditText e = new EditText(this);
      e.setInputType(InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_FLAG_DECIMAL | InputType.TYPE_NUMBER_FLAG_SIGNED);
      e.setKeyListener(DigitsKeyListener.getInstance("0123456789,.-"));
      e.setHint("0,00"); e.setHintTextColor(0xFFC9CBD2); e.setTextColor(INK); e.setTextSize(30);
      e.setTypeface(Typeface.create("sans-serif-condensed", Typeface.BOLD)); e.setBackground(null); e.setPadding(0, dp(2), 0, dp(2)); e.setSingleLine(true);
      e.setImeOptions(!buy && k == banks.size() - 1 ? EditorInfo.IME_ACTION_DONE : EditorInfo.IME_ACTION_NEXT);
      e.setOnEditorActionListener((v, id, ev) -> { if (id == EditorInfo.IME_ACTION_DONE) { save(); return true; } return false; });
      in.addView(e, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
      in.addView(text("€", 22, INK, true));
      card.addView(in);
      View ln = new View(this); ln.setBackgroundColor(LINE); card.addView(ln, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(2)));
      e.setOnFocusChangeListener((v, f) -> ln.setBackgroundColor(f ? BLUE : LINE));
      TextView er = text("", 12.5f, RED, false); er.setVisibility(View.GONE); card.addView(er);
      fields.add(e); errs.add(er);
    }
    if (buy) {
      place = new EditText(this); place.setHint("Où ? (facultatif)"); place.setHintTextColor(GREY2); place.setTextColor(INK); place.setTextSize(16); place.setBackground(null); place.setSingleLine(true);
      place.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES); place.setFilters(new android.text.InputFilter[]{ new android.text.InputFilter.LengthFilter(60) });
      place.setPadding(0, dp(14), 0, dp(10)); place.setImeOptions(EditorInfo.IME_ACTION_DONE);
      place.setOnEditorActionListener((v, id, ev) -> { if (id == EditorInfo.IME_ACTION_DONE) { save(); return true; } return false; });
      card.addView(place); View ln = new View(this); ln.setBackgroundColor(LINE); card.addView(ln, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(2)));
      place.setOnFocusChangeListener((v, f) -> ln.setBackgroundColor(f ? BLUE : LINE));
    }
    msg = text("", 12.5f, RED, false); msg.setVisibility(View.GONE); card.addView(msg);

    LinearLayout bar = new LinearLayout(this); bar.setGravity(Gravity.CENTER_VERTICAL); bar.setPadding(0, dp(14), 0, 0);
    TextView full = text(buy ? "Un autre jour ›" : "Tout dans Solde ›", 13.5f, GREY, false); full.setPadding(0, dp(12), dp(12), dp(12));
    full.setOnClickListener(v -> { startActivity(new Intent(this, MainActivity.class).putExtra("action", buy ? "achat" : "update").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); finish(); });
    bar.addView(full, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
    TextView ok = text("Enregistrer", 15, Color.WHITE, true); ok.setGravity(Gravity.CENTER); ok.setPadding(dp(24), 0, dp(24), 0);
    GradientDrawable obg = new GradientDrawable(); obg.setColor(INK); obg.setCornerRadius(dp(24)); ok.setBackground(obg);
    ok.setOnClickListener(v -> save());
    bar.addView(ok, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(48)));
    card.addView(bar);

    setContentView(root);
    /* la carte se pose au-dessus du clavier et de la barre de navigation (affichage bord à bord d'Android 15) */
    if (Build.VERSION.SDK_INT >= 30) root.setOnApplyWindowInsetsListener((v, ins) -> {
      android.graphics.Insets ime = ins.getInsets(WindowInsets.Type.ime()), sys = ins.getInsets(WindowInsets.Type.systemBars());
      v.setPadding(0, sys.top, 0, Math.max(ime.bottom, sys.bottom)); return WindowInsets.CONSUMED;
    });
    final EditText first = fields.get(fk);
    first.requestFocus();
    first.postDelayed(() -> { InputMethodManager im = (InputMethodManager) getSystemService(INPUT_METHOD_SERVICE); if (im != null) im.showSoftInput(first, InputMethodManager.SHOW_IMPLICIT); }, 120);
  }

  private void save() {
    List<long[]> got = new ArrayList<>(); List<Integer> at = new ArrayList<>(); boolean bad = false;
    for (int k = 0; k < fields.size(); k++) {
      String s = fields.get(k).getText().toString().trim(); TextView er = errs.get(k); er.setVisibility(View.GONE);
      if (s.isEmpty()) continue;
      long a = ReplyReceiver.cents(s);
      if (a == Long.MIN_VALUE || place != null && a == 0) { er.setText(place != null ? "Montant non compris. Exemple : 12,50" : "Montant non compris. Exemple : 312,40"); er.setVisibility(View.VISIBLE); bad = true; }
      else { got.add(new long[]{ a }); at.add(k); }
    }
    if (bad) return;
    if (got.isEmpty()) { msg.setText(place != null ? "Indiquez un montant." : "Saisissez au moins un solde."); msg.setVisibility(View.VISIBLE); return; }
    if (place != null) {
      String l = place.getText().toString().trim(); long a = got.get(0)[0]; if (!ReplyReceiver.push(this, "card", a, l, "q")) return;
      Notifs.prefs(this).edit().putLong("quickAt", System.currentTimeMillis()).apply(); QuickTile.refresh(this);
      Toast.makeText(this, "Achat noté : " + Notifs.eur(a) + (l.isEmpty() ? "" : ", " + l) + ".", Toast.LENGTH_LONG).show(); finish(); return;
    }
    StringBuilder sb = new StringBuilder();
    for (int j = 0; j < got.size(); j++) { String[] bk = banks.get(at.get(j)); ReplyReceiver.push(this, bk[0], got.get(j)[0], "q"); sb.append(j > 0 ? " · " : "").append(bk[1]).append(" ").append(Notifs.eur(got.get(j)[0])); }
    Notifs.prefs(this).edit().putLong("quickAt", System.currentTimeMillis()).apply();
    QuickTile.refresh(this);
    Toast.makeText(this, (got.size() > 1 ? "Enregistrés : " : "Enregistré : ") + sb + ". Recalcul à l'ouverture de Solde.", Toast.LENGTH_LONG).show();
    finish();
  }
}
