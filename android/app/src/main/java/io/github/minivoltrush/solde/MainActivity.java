package io.github.minivoltrush.solde;

import android.Manifest;
import android.app.Activity;
import android.content.pm.PackageManager;
import android.os.Build;
import java.io.InputStream;
import java.io.ByteArrayOutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import org.json.JSONObject;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/* Coquille Android : l'app tourne en local dans une WebView ; le réseau ne sert qu'aux cours de bourse. */
public class MainActivity extends Activity {
  private static final int PICK = 1;
  private WebView web;
  private ValueCallback<Uri[]> pending;

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    me = this;
    web = new WebView(this);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setAllowFileAccess(true);
    s.setBlockNetworkLoads(true); /* la page elle-même ne charge rien d'Internet : tout passe par le pont, donc par Net */
    web.setWebViewClient(new WebViewClient() {
      @Override public void onPageFinished(WebView v, String url) { if (insetJs != null) v.evaluateJavascript(insetJs, null); giveShare(); }
      @Override public boolean shouldOverrideUrlLoading(WebView v, String url) {
        if (url.startsWith("file:///android_asset/")) return false;
        startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
        return true;
      }
    });
    web.setWebChromeClient(new WebChromeClient() {
      @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
        if (pending != null) pending.onReceiveValue(null);
        pending = cb;
        Intent i = new Intent(Intent.ACTION_GET_CONTENT);
        i.addCategory(Intent.CATEGORY_OPENABLE);
        i.setType("*/*");
        if (p != null && p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        startActivityForResult(Intent.createChooser(i, "Fichier de données"), PICK);
        return true;
      }
    });
    web.addJavascriptInterface(new Bridge(), "AndroidBridge");
    if (b != null) web.restoreState(b); else web.loadUrl("file:///android_asset/index.html");
    setContentView(web);
    // Plein écran gardé ; l'app reçoit la place de la barre d'état et de la barre du bas, le clavier réduit la vue
    if (Build.VERSION.SDK_INT >= 30) web.setOnApplyWindowInsetsListener((v, ins) -> {
      android.graphics.Insets sys = ins.getInsets(android.view.WindowInsets.Type.systemBars());
      android.graphics.Insets kb = ins.getInsets(android.view.WindowInsets.Type.ime());
      float d = getResources().getDisplayMetrics().density;
      insetJs = "window.soldeInsets&&window.soldeInsets(" + Math.round(sys.top / d) + "," + Math.round(sys.bottom / d) + "," + Math.round(kb.bottom / d) + ")";
      web.evaluateJavascript(insetJs, null);
      return android.view.WindowInsets.CONSUMED;
    });
    pendingAction = getIntent().getStringExtra("action");
    if (b == null) takeShare(getIntent());
  }

  private String pendingAction, insetJs;
  @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); pendingAction = i.getStringExtra("action"); runAction(); takeShare(i); }
  private void runAction() {
    if (pendingAction == null) return;
    final String a = pendingAction; pendingAction = null;
    /* l'activité est exportée : une autre app peut l'ouvrir avec n'importe quel « action ». Liste blanche, puis texte échappé. */
    if (!a.matches("update|achat|depense|recap|week|bilan|invest|savings|patri|wrap|line:[A-Za-z0-9.=^_-]{1,30}")) return;
    web.postDelayed(() -> web.evaluateJavascript("window.soldeAction && window.soldeAction(" + JSONObject.quote(a) + ")", null), 400);
  }

  /* Capture d'une banque partagée à Solde (option « Capture de votre banque », coupée d'office) : l'alias .Partage, désactivé dans le
     manifeste, ne met Solde dans « Partager » que quand l'option l'active. Seule une image reçue par une adresse content:// est lue
     (jamais un chemin de fichier, qui pourrait viser ceux de l'app), réduite, gardée en mémoire et remise une fois à l'app. */
  private volatile String shared;
  private android.content.ComponentName shareAlias() { return new android.content.ComponentName(this, getPackageName() + ".Partage"); }
  private void takeShare(Intent i) {
    if (i == null || !Intent.ACTION_SEND.equals(i.getAction()) || (i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;
    Uri got = null; try { got = i.getParcelableExtra(Intent.EXTRA_STREAM); } catch (Exception e) { /* pièce d'un autre type : rien */ }
    final Uri u = got; i.setAction(Intent.ACTION_MAIN); i.removeExtra(Intent.EXTRA_STREAM);
    if (u == null || !"content".equals(u.getScheme()) || getPackageManager().getComponentEnabledSetting(shareAlias()) != PackageManager.COMPONENT_ENABLED_STATE_ENABLED) return;
    new Thread(() -> {
      try {
        final int max = 1600; /* le grand côté envoyé à Claude */
        android.graphics.BitmapFactory.Options o = new android.graphics.BitmapFactory.Options(); o.inJustDecodeBounds = true;
        try (InputStream in = getContentResolver().openInputStream(u)) { android.graphics.BitmapFactory.decodeStream(in, null, o); }
        if (o.outWidth <= 0 || o.outHeight <= 0 || (long) o.outWidth * o.outHeight > 40_000_000L) return;
        o.inSampleSize = 1; while (Math.max(o.outWidth, o.outHeight) / (o.inSampleSize * 2) >= max) o.inSampleSize *= 2;
        o.inJustDecodeBounds = false;
        android.graphics.Bitmap b;
        try (InputStream in = getContentResolver().openInputStream(u)) { b = android.graphics.BitmapFactory.decodeStream(in, null, o); }
        if (b == null) return;
        float f = (float) max / Math.max(b.getWidth(), b.getHeight());
        if (f < 1) b = android.graphics.Bitmap.createScaledBitmap(b, Math.max(1, Math.round(b.getWidth() * f)), Math.max(1, Math.round(b.getHeight() * f)), true);
        ByteArrayOutputStream bo = new ByteArrayOutputStream(); b.compress(android.graphics.Bitmap.CompressFormat.JPEG, 85, bo);
        shared = android.util.Base64.encodeToString(bo.toByteArray(), android.util.Base64.NO_WRAP);
        runOnUiThread(this::giveShare);
      } catch (Exception | OutOfMemoryError e) { /* image illisible : rien */ }
    }).start();
  }
  /* prévient l'app qu'une image attend, jamais tant qu'elle est verrouillée */
  private void giveShare() { if (shared != null && !(lockOn() && locked)) web.evaluateJavascript("window.soldeShare && window.soldeShare()", null); }

  @Override protected void onActivityResult(int req, int res, Intent data) {
    if (req == LOCK) { if (res == RESULT_OK) unlock(); else { authing = false; finish(); } return; }
    if (req == BK) { bkChosen(res == RESULT_OK && data != null ? data.getData() : null, data); return; }
    if (req == PICK && pending != null) {
      Uri[] out = null;
      if (res == RESULT_OK && data != null) {
        if (data.getClipData() != null) { int n = data.getClipData().getItemCount(); out = new Uri[n]; for (int k = 0; k < n; k++) out[k] = data.getClipData().getItemAt(k).getUri(); }
        else if (data.getData() != null) out = new Uri[]{ data.getData() };
      }
      pending.onReceiveValue(out);
      pending = null;
    }
  }

  /* Verrou : empreinte ou code du téléphone à l'ouverture et après 30 s en arrière-plan */
  private static final int LOCK = 7;
  private boolean locked = true, authing = false; private long away = 0;
  private boolean lockOn() { return getSharedPreferences("solde", MODE_PRIVATE).getBoolean("lock", false) && ((android.app.KeyguardManager) getSystemService(KEYGUARD_SERVICE)).isDeviceSecure(); }
  private void unlock() { locked = false; authing = false; web.setVisibility(android.view.View.VISIBLE); mirSync(); giveShare(); }
  private void askUnlock() {
    if (authing) return; authing = true; web.setVisibility(android.view.View.INVISIBLE);
    if (Build.VERSION.SDK_INT >= 29) {
      android.hardware.biometrics.BiometricPrompt.Builder bp = new android.hardware.biometrics.BiometricPrompt.Builder(this).setTitle("Solde").setSubtitle("Déverrouiller l'app");
      if (Build.VERSION.SDK_INT >= 30) bp.setAllowedAuthenticators(android.hardware.biometrics.BiometricManager.Authenticators.BIOMETRIC_WEAK | android.hardware.biometrics.BiometricManager.Authenticators.DEVICE_CREDENTIAL);
      else bp.setDeviceCredentialAllowed(true);
      bp.build().authenticate(new android.os.CancellationSignal(), getMainExecutor(), new android.hardware.biometrics.BiometricPrompt.AuthenticationCallback() {
        @Override public void onAuthenticationSucceeded(android.hardware.biometrics.BiometricPrompt.AuthenticationResult r) { unlock(); }
        @Override public void onAuthenticationError(int code, CharSequence msg) { authing = false; finish(); }
      });
    } else {
      Intent i = ((android.app.KeyguardManager) getSystemService(KEYGUARD_SERVICE)).createConfirmDeviceCredentialIntent("Solde", "Déverrouiller l'app");
      if (i == null) unlock(); else startActivityForResult(i, LOCK);
    }
  }
  @Override protected void onStop() { super.onStop(); if (!authing) away = System.currentTimeMillis(); }
  @Override protected void onStart() { super.onStart(); if (!authing && away > 0 && System.currentTimeMillis() - away > 30000) locked = true; }

  @Override protected void onResume() { super.onResume(); if (lockOn() && locked) askUnlock(); else if (!authing) { locked = false; web.setVisibility(android.view.View.VISIBLE); } if (web != null) { web.evaluateJavascript("window.soldeResume && window.soldeResume()", null); runAction(); } devant = true; mirSync(); }
  @Override protected void onPause() { super.onPause(); devant = false; mirSync(); }

  @Override protected void onSaveInstanceState(Bundle out) { super.onSaveInstanceState(out); web.saveState(out); }

  @Override public void onRequestPermissionsResult(int r, String[] p, int[] g) { web.evaluateJavascript("window.soldeResume && window.soldeResume()", null); }

  @Override public void onBackPressed() {
    web.evaluateJavascript("window.soldeBack ? window.soldeBack() : false", v -> { if (!"true".equals(v)) MainActivity.super.onBackPressed(); });
  }

  /* ---------- ZebraDex (BETA) : lecture des montants affichés sur la page de collection ---------- */
  static MainActivity me;
  static String zbJs(android.content.Context c) {
    try (java.io.InputStream in = c.getAssets().open("zb.js")) { ByteArrayOutputStream bo = new ByteArrayOutputStream(); byte[] buf = new byte[8192]; int n; while ((n = in.read(buf)) > 0) bo.write(buf, 0, n); return bo.toString("UTF-8"); }
    catch (Exception e) { return "JSON.stringify({error:'lecteur absent'})"; }
  }
  static void zbResult(String jsonString) {
    if (me == null || me.web == null) return;
    final String js = "window.soldeZb && window.soldeZb(" + (jsonString == null ? "null" : jsonString) + ")";
    me.runOnUiThread(() -> me.web.evaluateJavascript(js, null));
  }
  private WebView zbHidden;
  void zbStop() { WebView h = zbHidden; zbHidden = null; if (h == null) return; if (h.getParent() != null) ((android.view.ViewGroup) h.getParent()).removeView(h); h.destroy(); }
  /* Clé AES du Keystore Android (jamais exportable ni sauvegardée) : chiffre la clé de l'IA et celle du miroir */
  private static javax.crypto.SecretKey ksKey(String alias) throws Exception {
    java.security.KeyStore ks = java.security.KeyStore.getInstance("AndroidKeyStore"); ks.load(null);
    if (!ks.containsAlias(alias)) {
      javax.crypto.KeyGenerator g = javax.crypto.KeyGenerator.getInstance(android.security.keystore.KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
      g.init(new android.security.keystore.KeyGenParameterSpec.Builder(alias, android.security.keystore.KeyProperties.PURPOSE_ENCRYPT | android.security.keystore.KeyProperties.PURPOSE_DECRYPT)
        .setBlockModes(android.security.keystore.KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(android.security.keystore.KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).build());
      return g.generateKey();
    }
    return ((java.security.KeyStore.SecretKeyEntry) ks.getEntry(alias, null)).getSecretKey();
  }

  /* ---------- Authenticité ----------
     Empreinte SHA-256 du certificat de la clé de l'auteur. La CI refuse de publier un APK signé par une autre clé
     (.github/workflows/apk.yml lit cette ligne), le README la publie, l'app la compare à la sienne (pont signer). */
  static final String SIGNER = "61:EB:BE:23:87:FE:B4:22:5D:F2:07:2F:2D:E4:99:E4:62:B2:4B:C4:D5:9D:5C:2A:0D:85:A3:EA:8D:F8:8C:9A";
  /** Empreinte du certificat qui a signé cette copie de l'app (le plus récent en cas de rotation), en hexadécimal séparé par « : ». */
  static String signerOf(android.content.Context c) throws Exception {
    PackageManager pm = c.getPackageManager(); android.content.pm.Signature[] sg;
    if (Build.VERSION.SDK_INT >= 28) {
      android.content.pm.SigningInfo si = pm.getPackageInfo(c.getPackageName(), PackageManager.GET_SIGNING_CERTIFICATES).signingInfo;
      sg = si.hasMultipleSigners() ? si.getApkContentsSigners() : si.getSigningCertificateHistory();
    } else {
      @SuppressWarnings("deprecation") android.content.pm.Signature[] old = pm.getPackageInfo(c.getPackageName(), PackageManager.GET_SIGNATURES).signatures;
      sg = old;
    }
    byte[] d = java.security.MessageDigest.getInstance("SHA-256").digest(sg[sg.length - 1].toByteArray());
    StringBuilder b = new StringBuilder();
    for (byte x : d) { if (b.length() > 0) b.append(':'); b.append(String.format("%02X", x & 0xff)); }
    return b.toString();
  }
  /* ---------- Sauvegardes dans Google Drive (Sauvegarde.java, reglages/drive.js) ----------
     L'utilisateur crée lui-même le fichier dans le sélecteur d'Android (Drive, dossier de son choix) ; l'app garde le droit d'écrire dans ce seul
     fichier, sans compte relié ni permission, et le remplit à l'ouverture, une fois par jour. L'envoi est fait par l'app Drive.
     Adresse, sel et clé (chiffrée par le Keystore) restent ici, jamais dans S ni rendus au WebView. */
  private static final int BK = 9; private static final String BK_ALIAS = "solde_backup_key";
  private static final java.util.concurrent.ExecutorService BK_EX = java.util.concurrent.Executors.newSingleThreadExecutor();
  private String bkCode; private java.util.TreeMap<String, String> bkLu;
  private android.content.SharedPreferences bkPrefs() { return getSharedPreferences("sauvegarde_drive", MODE_PRIVATE); }
  private java.io.File bkDir() { return new java.io.File(getNoBackupFilesDir(), "copies"); }
  private void bkSay(String op, String err, org.json.JSONArray days) {
    try { JSONObject o = new JSONObject().put("op", op).put("err", err == null ? "" : err); if (days != null) o.put("days", days); String js = "window.soldeBk && window.soldeBk(" + o + ")"; runOnUiThread(() -> { if (web != null) web.evaluateJavascript(js, null); }); } catch (Exception e) { }
  }
  private boolean bkPermis(Uri u) { for (android.content.UriPermission p : getContentResolver().getPersistedUriPermissions()) if (p.getUri().equals(u) && p.isWritePermission()) return true; return false; }
  private String bkName(Uri u) {
    try (android.database.Cursor c = getContentResolver().query(u, new String[]{ android.provider.OpenableColumns.DISPLAY_NAME }, null, null, null)) { if (c != null && c.moveToFirst() && c.getString(0) != null) return c.getString(0); } catch (Exception e) { }
    return "solde-sauvegardes.solde";
  }
  /* où est le fichier : drive, tel (la mémoire du téléphone : ne protège pas d'une perte) ou autre */
  private static String bkWhere(Uri u) { String a = String.valueOf(u.getAuthority()); return a.startsWith("com.google.android.apps.docs") ? "drive" : a.startsWith("com.android.externalstorage") || a.startsWith("com.android.providers.") ? "tel" : "autre"; }
  private void bkRelease(String old) { if (old != null) try { getContentResolver().releasePersistableUriPermission(Uri.parse(old), Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION); } catch (Exception e) { } }
  private void bkChosen(Uri u, Intent data) {
    final String code = bkCode; bkCode = null;
    if (u == null) { bkSay("link", "annule", null); return; }
    if (code == null) { bkSay("link", "relance", null); return; }
    try { getContentResolver().takePersistableUriPermission(u, data.getFlags() & (Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION)); } catch (Exception e) { }
    if (!bkPermis(u)) { bkSay("link", "durable", null); return; }
    BK_EX.execute(() -> {
      try {
        String old = bkPrefs().getString("uri", null); android.content.SharedPreferences.Editor ed = bkPrefs().edit().clear().putString("uri", u.toString()).putString("name", bkName(u)).putString("where", bkWhere(u));
        if (!code.isEmpty()) {
          byte[] sel = Sauvegarde.sel(), k = Sauvegarde.cle(code, sel, Sauvegarde.TOURS); javax.crypto.Cipher c = javax.crypto.Cipher.getInstance("AES/GCM/NoPadding"); c.init(javax.crypto.Cipher.ENCRYPT_MODE, ksKey(BK_ALIAS));
          ed.putString("sel", android.util.Base64.encodeToString(sel, android.util.Base64.NO_WRAP)).putString("k", android.util.Base64.encodeToString(c.getIV(), android.util.Base64.NO_WRAP) + ":" + android.util.Base64.encodeToString(c.doFinal(k), android.util.Base64.NO_WRAP));
        }
        ed.commit(); if (old != null && !old.equals(u.toString())) bkRelease(old); bkSay("link", null, null);
      } catch (Exception e) { bkSay("link", "echec", null); }
    });
  }
  /* « wt » remplace tout le contenu ; certains emplacements ne connaissent que « rwt » ou « w » (le format supporte une fin restée là) */
  private OutputStream bkOut(Uri u) throws Exception {
    Exception last = null;
    for (String m : new String[]{ "wt", "rwt", "w" }) try { OutputStream o = getContentResolver().openOutputStream(u, m); if (o != null) return o; } catch (SecurityException e) { throw e; } catch (Exception e) { last = e; }
    throw last != null ? last : new java.io.IOException("fermé");
  }
  private void bkDo(String day, String json) {
    android.content.SharedPreferences p = bkPrefs(); String us = p.getString("uri", null), err = null; if (us == null) { bkSay("write", "absent", null); return; }
    boolean dehors = !"tel".equals(p.getString("where", "")); /* un fichier gardé dans le téléphone n'en sort pas */
    if (dehors && !Net.ok(this, "drive")) { bkSay("write", "coupe", null); return; }
    try {
      Uri u = Uri.parse(us); if (!bkPermis(u)) throw new SecurityException(); if (dehors) Net.note(this, "drive");
      byte[] k = null, sel = null; String v = p.getString("k", null);
      if (v != null) try {
        String[] x = v.split(":"); javax.crypto.Cipher c = javax.crypto.Cipher.getInstance("AES/GCM/NoPadding"); c.init(javax.crypto.Cipher.DECRYPT_MODE, ksKey(BK_ALIAS), new javax.crypto.spec.GCMParameterSpec(128, android.util.Base64.decode(x[0], android.util.Base64.NO_WRAP)));
        k = c.doFinal(android.util.Base64.decode(x[1], android.util.Base64.NO_WRAP)); sel = android.util.Base64.decode(p.getString("sel", ""), android.util.Base64.NO_WRAP);
      } catch (Exception e) { throw new SecurityException(); }
      java.util.TreeMap<String, String> m = Sauvegarde.ajouter(bkDir(), day, json); byte[] out = Sauvegarde.ecrire(m, k, sel, Sauvegarde.TOURS);
      try (OutputStream o = bkOut(u)) { o.write(out); }
      p.edit().putLong("last", System.currentTimeMillis()).putString("from", m.firstKey()).putInt("n", m.size()).remove("err").remove("errAt").commit();
    } catch (SecurityException e) { err = "acces"; } catch (java.io.FileNotFoundException e) { err = "absent"; } catch (Exception e) { err = "echec"; }
    if (err != null) p.edit().putString("err", err).putLong("errAt", System.currentTimeMillis()).commit();
    bkSay("write", err, null);
  }

  /* ---------- Miroir PC (développement, Miroir.java) ----------
     Le serveur ne tourne que l'app au premier plan et déverrouillée (onResume, unlock, onPause), et seulement pendant un appairage
     ou une fois un PC appairé (sauf lien en pause) : avant tout appairage, rien n'écoute. Pause et clé du miroir gardées ici, jamais dans S. */
  private static final String MIR_ALIAS = "solde_mirror_key";
  private Miroir miroir;
  private boolean devant;
  private android.content.SharedPreferences mirPrefs() { return getSharedPreferences("miroir_local", MODE_PRIVATE); }
  /* lien en pause : réglage « pause » ; avant la 4.2.14, l'option « on » coupée après un appairage vaut une pause */
  private boolean mirPaused() { android.content.SharedPreferences p = mirPrefs(); return p.contains("pause") ? p.getBoolean("pause", false) : p.contains("on") && !p.getBoolean("on", false) && p.contains("k"); }
  private boolean mirOn() { return mir().apparie() && !mirPaused(); }
  private synchronized Miroir mir() {
    if (miroir != null) return miroir;
    byte[] k = null;
    try {
      String v = mirPrefs().getString("k", null);
      if (v != null) { String[] p = v.split(":"); javax.crypto.Cipher c = javax.crypto.Cipher.getInstance("AES/GCM/NoPadding"); c.init(javax.crypto.Cipher.DECRYPT_MODE, ksKey(MIR_ALIAS), new javax.crypto.spec.GCMParameterSpec(128, android.util.Base64.decode(p[0], android.util.Base64.NO_WRAP))); k = c.doFinal(android.util.Base64.decode(p[1], android.util.Base64.NO_WRAP)); }
    } catch (Exception e) { k = null; }
    miroir = new Miroir(new Miroir.Hote() {
      public void cle(byte[] n) {
        try {
          if (n == null) { mirPrefs().edit().remove("k").commit(); return; }
          javax.crypto.Cipher c = javax.crypto.Cipher.getInstance("AES/GCM/NoPadding"); c.init(javax.crypto.Cipher.ENCRYPT_MODE, ksKey(MIR_ALIAS));
          mirPrefs().edit().putString("k", android.util.Base64.encodeToString(c.getIV(), android.util.Base64.NO_WRAP) + ":" + android.util.Base64.encodeToString(c.doFinal(n), android.util.Base64.NO_WRAP)).commit();
        } catch (Exception e) { }
      }
      /* le PC a envoyé ses données : l'app les propose (reglages/miroir.js, mirIn), rien n'est remplacé sans accord */
      public void recu() { runOnUiThread(() -> { if (web != null) web.evaluateJavascript("window.soldeMirrorIn && window.soldeMirrorIn()", null); }); }
      /* un PC vient d'être appairé : l'app lui envoie ses données (reglages/miroir.js, soldeMirrorPaired) */
      public void appaire() { runOnUiThread(() -> { if (web != null) web.evaluateJavascript("window.soldeMirrorPaired && window.soldeMirrorPaired()", null); }); }
    }, k);
    return miroir;
  }
  private void mirSync() { if ((mirOn() || mir().ouvert()) && devant && !locked && !authing) mir().demarrer(); else if (miroir != null) miroir.arreter(); }

  class Bridge {
    @JavascriptInterface public void zbOpen() { if (Net.ok(MainActivity.this, "zebra")) runOnUiThread(() -> startActivity(new Intent(MainActivity.this, ZebraActivity.class))); }
    /* Actualisation sans ouvrir ZebraDex : une WebView invisible, attachée à la fenêtre (sinon Android ne lance ni ses minuteries ni le rendu des pages),
       lit les 4 pages l'une après l'autre. Chaque page est lue 3,5 s après son chargement, ou au plus tard 15 s après son ouverture. */
    @JavascriptInterface public void zbRefresh() {
      runOnUiThread(() -> {
        zbStop(); if (!Net.ok(MainActivity.this, "zebra")) { zbResult("null"); return; } Net.note(MainActivity.this, "zebra");
        final android.os.Handler hd = new android.os.Handler(android.os.Looper.getMainLooper());
        final WebView h = new WebView(MainActivity.this); zbHidden = h;
        h.getSettings().setJavaScriptEnabled(true); h.getSettings().setDomStorageEnabled(true);
        android.webkit.CookieManager.getInstance().setAcceptThirdPartyCookies(h, true);
        h.setAlpha(0.01f); h.setClickable(false); h.setFocusable(false); h.setImportantForAccessibility(android.view.View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        ((android.view.ViewGroup) web.getParent()).addView(h, 0, new android.view.ViewGroup.LayoutParams(android.view.ViewGroup.LayoutParams.MATCH_PARENT, android.view.ViewGroup.LayoutParams.MATCH_PARENT));
        final int[] page = { 0 };
        final Runnable[] read = new Runnable[1];
        final Runnable go = new Runnable() { public void run() {
          if (zbHidden != h) return;
          final int my = page[0];
          h.evaluateJavascript(zbJs(MainActivity.this), res -> {
            if (zbHidden != h || page[0] != my) return;
            zbResult(res);
            String nx = ZebraActivity.next(h.getUrl());
            if (nx == null || (res != null && res.contains("login\\\":true"))) { zbStop(); return; }
            page[0]++; final int pg = page[0]; h.loadUrl(nx);
            hd.postDelayed(() -> { if (page[0] == pg) read[0].run(); }, 15000);
          });
        } };
        read[0] = go;
        h.setWebViewClient(new WebViewClient() {
          @Override public void onPageFinished(WebView v, String url) { final int pg = page[0]; hd.removeCallbacksAndMessages("p" + pg); hd.postAtTime(() -> { if (page[0] == pg) go.run(); }, "p" + pg, android.os.SystemClock.uptimeMillis() + 3500); }
        });
        hd.postDelayed(() -> { if (page[0] == 0 && zbHidden == h) go.run(); }, 15000);
        hd.postDelayed(() -> { if (zbHidden == h) { zbResult("\"{\\\"error\\\":\\\"délai dépassé\\\"}\""); zbStop(); } }, 75000);
        h.loadUrl(ZebraActivity.START);
      });
    }
    @JavascriptInterface public String sharePull() { if (lockOn() && locked) return ""; String s = shared; shared = null; return s == null ? "" : s; }
    @JavascriptInterface public void setShareIn(boolean on) {
      PackageManager pm = getPackageManager(); android.content.ComponentName c = shareAlias();
      int want = on ? PackageManager.COMPONENT_ENABLED_STATE_ENABLED : PackageManager.COMPONENT_ENABLED_STATE_DEFAULT;
      if (pm.getComponentEnabledSetting(c) != want) pm.setComponentEnabledSetting(c, want, PackageManager.DONT_KILL_APP);
    }
    @JavascriptInterface public boolean lockAvailable() { return ((android.app.KeyguardManager) getSystemService(KEYGUARD_SERVICE)).isDeviceSecure(); }
    @JavascriptInterface public void setLock(boolean on) { getSharedPreferences("solde", MODE_PRIVATE).edit().putBoolean("lock", on).apply(); if (on) locked = false; }
    /* Sauvegardes dans Drive : état du lien ; choisir l'emplacement (code vide : sans code) ; copie du jour ; couper ; relire un fichier */
    @JavascriptInterface public String bkState() {
      android.content.SharedPreferences p = bkPrefs(); boolean on = p.contains("uri");
      try { JSONObject o = new JSONObject().put("on", on); if (on) o.put("name", p.getString("name", "")).put("where", p.getString("where", "autre")).put("code", p.contains("k")).put("last", p.getLong("last", 0)).put("n", p.getInt("n", 0)).put("from", p.getString("from", "")).put("err", p.getString("err", "")).put("errAt", p.getLong("errAt", 0)); return o.toString(); } catch (Exception e) { return "{\"on\":false}"; }
    }
    @JavascriptInterface public void bkLink(String code) {
      bkCode = code == null ? "" : code;
      runOnUiThread(() -> {
        Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT); i.addCategory(Intent.CATEGORY_OPENABLE); i.setType("application/octet-stream"); i.putExtra(Intent.EXTRA_TITLE, "solde-sauvegardes.solde");
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
        try { startActivityForResult(i, BK); } catch (Exception e) { bkCode = null; bkSay("link", "echec", null); }
      });
    }
    @JavascriptInterface public void bkWrite(String day, String json) { BK_EX.execute(() -> bkDo(day, json)); }
    @JavascriptInterface public void bkForget() { BK_EX.execute(() -> { bkRelease(bkPrefs().getString("uri", null)); bkPrefs().edit().clear().commit(); Sauvegarde.vider(bkDir()); bkSay("forget", null, null); }); }
    @JavascriptInterface public boolean bkHasCode(String text) { return Sauvegarde.aUnCode(text); }
    @JavascriptInterface public void bkOpen(String text, String code) {
      BK_EX.execute(() -> { try { bkLu = Sauvegarde.lire(text, code); org.json.JSONArray a = new org.json.JSONArray(); for (String d : bkLu.descendingKeySet()) a.put(d); bkSay("open", null, a); } catch (Sauvegarde.CodeFaux e) { bkSay("open", "code", null); } catch (Exception e) { bkSay("open", "format", null); } });
    }
    @JavascriptInterface public String bkTake(String day) { java.util.TreeMap<String, String> m = bkLu; String s = m == null ? null : m.get(day); return s == null ? "" : s; }
    /* Enregistre la sauvegarde dans Téléchargements ; renvoie le dossier */
    @JavascriptInterface public String saveFile(String name, String text) throws Exception {
      ContentValues cv = new ContentValues();
      cv.put(MediaStore.Downloads.DISPLAY_NAME, name);
      cv.put(MediaStore.Downloads.MIME_TYPE, "application/json");
      cv.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
      Uri u = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
      try (OutputStream o = getContentResolver().openOutputStream(u)) { o.write(text.getBytes(StandardCharsets.UTF_8)); }
      return "Téléchargements";
    }

    /* Export pour une IA : fichier dans Téléchargements, puis menu Partager (Claude, mail, drive…) */
    @JavascriptInterface public void shareFile(String name, String text, String mime) throws Exception {
      ContentValues cv = new ContentValues();
      cv.put(MediaStore.Downloads.DISPLAY_NAME, name);
      cv.put(MediaStore.Downloads.MIME_TYPE, mime);
      cv.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
      Uri u = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
      try (OutputStream o = getContentResolver().openOutputStream(u)) { o.write(text.getBytes(StandardCharsets.UTF_8)); }
      Intent i = new Intent(Intent.ACTION_SEND);
      i.setType("text/plain");
      i.putExtra(Intent.EXTRA_STREAM, u);
      i.putExtra(Intent.EXTRA_SUBJECT, name);
      i.setClipData(android.content.ClipData.newRawUri(name, u));
      i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
      runOnUiThread(() -> startActivity(Intent.createChooser(i, "Envoyer l'export")));
    }

    /* Image à partager (cash flow, année, semaine en Bourse), ou animation du récap d'un projet (previsionnel/recap-partage.js) : PNG, ou GIF
       d'après son nom, reçu en base64, enregistré dans Images › Solde, puis menu Partager */
    @JavascriptInterface public void shareImage(String name, String b64) throws Exception {
      byte[] img = android.util.Base64.decode(b64, android.util.Base64.DEFAULT);
      String type = name.endsWith(".gif") ? "image/gif" : "image/png";
      ContentValues cv = new ContentValues();
      cv.put(MediaStore.Images.Media.DISPLAY_NAME, name);
      cv.put(MediaStore.Images.Media.MIME_TYPE, type);
      cv.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/Solde");
      Uri u = getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, cv);
      try (OutputStream o = getContentResolver().openOutputStream(u)) { o.write(img); }
      Intent i = new Intent(Intent.ACTION_SEND);
      i.setType(type);
      i.putExtra(Intent.EXTRA_STREAM, u);
      i.setClipData(android.content.ClipData.newRawUri(name, u));
      i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
      runOnUiThread(() -> startActivity(Intent.createChooser(i, "Partager")));
    }

    /* Bilan de patrimoine (patrimoine/rapport-page.js) : PDF reçu en base64, enregistré dans Téléchargements, puis menu Partager */
    @JavascriptInterface public void sharePdf(String name, String b64) throws Exception {
      byte[] pdf = android.util.Base64.decode(b64, android.util.Base64.DEFAULT);
      ContentValues cv = new ContentValues();
      cv.put(MediaStore.Downloads.DISPLAY_NAME, name);
      cv.put(MediaStore.Downloads.MIME_TYPE, "application/pdf");
      cv.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
      Uri u = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
      try (OutputStream o = getContentResolver().openOutputStream(u)) { o.write(pdf); }
      Intent i = new Intent(Intent.ACTION_SEND);
      i.setType("application/pdf");
      i.putExtra(Intent.EXTRA_STREAM, u);
      i.putExtra(Intent.EXTRA_SUBJECT, name.replace(".pdf", ""));
      i.setClipData(android.content.ClipData.newRawUri(name, u));
      i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
      runOnUiThread(() -> startActivity(Intent.createChooser(i, "Envoyer le bilan")));
    }

    @JavascriptInterface public void setPlan(String plan, boolean on, int h, int m, boolean weekly) { Notifs.save(MainActivity.this, plan, on, h, m, weekly); }
    @JavascriptInterface public void setWidgets(String json) { WidgetKit.save(MainActivity.this, json); WidgetKit.refreshQuotes(MainActivity.this, false); WrapReceiver.schedule(MainActivity.this); }
    /* Alertes de cours ([{ key, sym, name, cur, side, v, once }], clé de E.alertKey) : l'état de celles qui ne sont plus posées s'oublie */
    @JavascriptInterface public void setAlerts(String json) {
      android.content.SharedPreferences p = Notifs.prefs(MainActivity.this); if (json.equals(p.getString("alerts", null))) return;
      try {
        org.json.JSONArray a = new org.json.JSONArray(json); JSONObject st = new JSONObject(p.getString("alertsHit", "{}")), kept = new JSONObject();
        for (int i = 0; i < a.length(); i++) { String k = a.getJSONObject(i).getString("key"); if (st.has(k)) kept.put(k, st.get(k)); }
        p.edit().putString("alerts", json).putString("alertsHit", kept.toString()).apply(); Notifs.schedule(MainActivity.this);
      } catch (Exception e) { }
    }
    /* les alertes qui ont sonné : { clé: { in, d: jour, p: cours } } (Notifs.alerts) */
    @JavascriptInterface public String alertsHit() { return Notifs.prefs(MainActivity.this).getString("alertsHit", "{}"); }
    @JavascriptInterface public boolean notifAllowed() { return Build.VERSION.SDK_INT < 33 || checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED; }
    @JavascriptInterface public void askNotif() { if (Build.VERSION.SDK_INT >= 33) runOnUiThread(() -> requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 2)); }
    /* Saisie depuis la notification : comptes proposés en boutons ([{ id, n }], vide = désactivé), puis file des soldes tapés (ReplyReceiver) */
    @JavascriptInterface public void setVolet(String json) { Volet.set(MainActivity.this, json); } /* le reste à vivre dans le volet */
    @JavascriptInterface public boolean lockShows() { return Volet.lockShows(MainActivity.this); }
    @JavascriptInterface public void setReply(String json) { Notifs.prefs(MainActivity.this).edit().putString("reply", json).apply(); }
    @JavascriptInterface public String replyPull() {
      String q = ReplyReceiver.pull(MainActivity.this);
      /* la confirmation « Solde saisi » n'a plus lieu d'être une fois l'app ouverte */
      if (!"[]".equals(q)) try { if (!"[]".equals(Notifs.prefs(MainActivity.this).getString("done", "[]"))) ((android.app.NotificationManager) getSystemService(NOTIFICATION_SERVICE)).cancel(1); } catch (Exception e) { }
      return q;
    }
    /* Saisie rapide (QuickEntry, tuile QuickTile, raccourcis de l'icône) : banques { banks: [{ id, n, b }], hid } envoyées par l'app */
    @JavascriptInterface public void setQuick(String json) { Notifs.prefs(MainActivity.this).edit().putString("quick", json).apply(); QuickTile.shortcuts(MainActivity.this, json); }
    @JavascriptInterface public boolean canAddTile() { return Build.VERSION.SDK_INT >= 33; }
    /* Android 13+ : propose d'ajouter la tuile au volet (boîte de dialogue du système) */
    @JavascriptInterface public void addTile() {
      if (Build.VERSION.SDK_INT < 33) return;
      runOnUiThread(() -> {
        android.app.StatusBarManager sb = getSystemService(android.app.StatusBarManager.class); if (sb == null) return;
        sb.requestAddTileService(new android.content.ComponentName(MainActivity.this, QuickTile.class), "Solde", android.graphics.drawable.Icon.createWithResource(MainActivity.this, R.drawable.ic_notif), getMainExecutor(),
          r -> runOnUiThread(() -> android.widget.Toast.makeText(MainActivity.this, r == android.app.StatusBarManager.TILE_ADD_REQUEST_RESULT_TILE_ALREADY_ADDED ? "La tuile Solde est déjà dans le volet." : r == android.app.StatusBarManager.TILE_ADD_REQUEST_RESULT_TILE_ADDED ? "Tuile Solde ajoutée au volet." : "Tuile non ajoutée.", android.widget.Toast.LENGTH_SHORT).show()));
      });
    }
    @JavascriptInterface public void test(String t, String b) { Notifs.show(MainActivity.this, t, b); }
    /* « Envoyer un essai » : le jour du plan, tel qu'il arrivera */
    @JavascriptInterface public void testDay(String day) { try { Notifs.showDay(MainActivity.this, new org.json.JSONObject(day)); } catch (Exception e) { } }

    /* GET pour les cours : réponse rendue à window.__httpDone(id, code, texte) */
    /* Logo d'une banque : icône du site (apple-touch-icon), sinon Google puis DuckDuckGo. Renvoyé en PNG base64, refusé s'il fait moins de 32 px. */
    @JavascriptInterface public void logo(String domain) {
      if (domain == null || !domain.matches("[a-z0-9.-]{3,60}") || !Net.ok(MainActivity.this, "logos")) return;
      new Thread(() -> {
        String[] urls = { "https://" + domain + "/apple-touch-icon.png", "https://www." + domain + "/apple-touch-icon.png", "https://www." + domain + "/apple-touch-icon-precomposed.png", "https://www.google.com/s2/favicons?domain=" + domain + "&sz=128", "https://www.google.com/s2/favicons?domain=www." + domain + "&sz=128", "https://icon.horse/icon/" + domain, "https://icons.duckduckgo.com/ip3/" + domain + ".ico", "https://icons.duckduckgo.com/ip3/www." + domain + ".ico" };
        String out = "";
        for (String u : urls) {
          try {
            HttpURLConnection c = Net.ouvrir(MainActivity.this, u, "logos");
            c.setConnectTimeout(8000); c.setReadTimeout(8000); c.setInstanceFollowRedirects(true);
            c.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/124 Mobile Safari/537.36");
            if (c.getResponseCode() != 200) continue;
            InputStream in = c.getInputStream(); ByteArrayOutputStream bo = new ByteArrayOutputStream(); byte[] buf = new byte[8192]; int n; int tot = 0;
            while ((n = in.read(buf)) > 0 && tot < 600000) { bo.write(buf, 0, n); tot += n; } in.close();
            byte[] b = bo.toByteArray(); android.graphics.Bitmap bm = android.graphics.BitmapFactory.decodeByteArray(b, 0, b.length);
            if (bm == null || bm.getWidth() < 32) continue;
            if (bm.getWidth() > 128) bm = android.graphics.Bitmap.createScaledBitmap(bm, 128, Math.max(1, bm.getHeight() * 128 / bm.getWidth()), true);
            ByteArrayOutputStream png = new ByteArrayOutputStream(); bm.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, png);
            out = "data:image/png;base64," + android.util.Base64.encodeToString(png.toByteArray(), android.util.Base64.NO_WRAP); break;
          } catch (Exception e) { }
        }
        final String js = "window.soldeLogoDone && window.soldeLogoDone(" + JSONObject.quote(domain) + "," + JSONObject.quote(out) + ")";
        runOnUiThread(() -> web.evaluateJavascript(js, null));
      }).start();
    }
    /* Adresses autorisées (Acces.ADRESSES) : cours (Yahoo), mises à jour (GitHub), change (BCE via Frankfurter), ISIN (OpenFIGI), inflation (Insee).
       Anthropic n'en est pas : la page n'y va que par aiAsk, qui ajoute la clé. */
    private boolean allowed(String url) { String s = Acces.service(url); return s != null && !"claude".equals(s); }
    private void http(String url, String body, int id) {
      new Thread(() -> {
        int code = 0; String out = "";
        try {
          if (!allowed(url)) throw new SecurityException("hôte refusé");
          HttpURLConnection c = Net.ouvrir(MainActivity.this, url, Acces.service(url));
          c.setConnectTimeout(10000); c.setReadTimeout(12000);
          c.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/124 Mobile Safari/537.36");
          c.setRequestProperty("Accept", "application/json, application/xml");
          if (body != null) { c.setRequestMethod("POST"); c.setDoOutput(true); c.setRequestProperty("Content-Type", "application/json"); try (OutputStream o = c.getOutputStream()) { o.write(body.getBytes(StandardCharsets.UTF_8)); } }
          code = c.getResponseCode();
          InputStream in = code < 400 ? c.getInputStream() : c.getErrorStream();
          ByteArrayOutputStream bo = new ByteArrayOutputStream(); byte[] buf = new byte[8192]; int n;
          if (in != null) { while ((n = in.read(buf)) > 0) bo.write(buf, 0, n); in.close(); }
          out = bo.toString("UTF-8");
        } catch (Exception e) { code = 0; out = String.valueOf(e.getMessage()); }
        final String js = "window.__httpDone(" + id + "," + code + "," + JSONObject.quote(out) + ")";
        runOnUiThread(() -> web.evaluateJavascript(js, null));
      }).start();
    }
    /* ---------- IA : la clé API Claude reste sur le téléphone ----------
       Chiffrée par une clé AES du Keystore Android (jamais exportable ni sauvegardée), jamais renvoyée au WebView :
       c'est le code Java qui l'ajoute à la requête, envoyée uniquement à api.anthropic.com. */
    private static final String AI_ALIAS = "solde_ai_key", AI_URL = "https://api.anthropic.com/v1/messages";
    private android.content.SharedPreferences aiPrefs() { return getSharedPreferences("ai_local", MODE_PRIVATE); }
    private javax.crypto.SecretKey aiSecret() throws Exception { return ksKey(AI_ALIAS); }
    private String aiKey() {
      try {
        String v = aiPrefs().getString("k", null); if (v == null) return null; String[] p = v.split(":");
        javax.crypto.Cipher c = javax.crypto.Cipher.getInstance("AES/GCM/NoPadding");
        c.init(javax.crypto.Cipher.DECRYPT_MODE, aiSecret(), new javax.crypto.spec.GCMParameterSpec(128, android.util.Base64.decode(p[0], android.util.Base64.NO_WRAP)));
        return new String(c.doFinal(android.util.Base64.decode(p[1], android.util.Base64.NO_WRAP)), StandardCharsets.UTF_8);
      } catch (Exception e) { return null; }
    }
    private String hint(String k) { return k == null || k.isEmpty() ? "" : "…" + k.substring(Math.max(0, k.length() - 4)); }
    @JavascriptInterface public String aiKeyHint() { return hint(aiKey()); }
    @JavascriptInterface public String aiSetKey(String key) throws Exception {
      String k = key == null ? "" : key.trim(); if (k.isEmpty()) { aiClear(); return ""; }
      javax.crypto.Cipher c = javax.crypto.Cipher.getInstance("AES/GCM/NoPadding"); c.init(javax.crypto.Cipher.ENCRYPT_MODE, aiSecret());
      String v = android.util.Base64.encodeToString(c.getIV(), android.util.Base64.NO_WRAP) + ":" + android.util.Base64.encodeToString(c.doFinal(k.getBytes(StandardCharsets.UTF_8)), android.util.Base64.NO_WRAP);
      aiPrefs().edit().putString("k", v).commit(); return hint(k);
    }
    @JavascriptInterface public void aiClear() { aiPrefs().edit().remove("k").commit(); }
    @JavascriptInterface public void aiAsk(String body, int id) {
      new Thread(() -> {
        int code = 0; String out = "";
        try {
          String k = aiKey(); if (k == null) throw new IllegalStateException("aucune clé");
          HttpURLConnection c = Net.ouvrir(MainActivity.this, AI_URL, "claude");
          c.setConnectTimeout(10000); c.setReadTimeout(170000); /* une lecture de relevés écrit longtemps */ c.setRequestMethod("POST"); c.setDoOutput(true);
          c.setRequestProperty("content-type", "application/json"); c.setRequestProperty("x-api-key", k); c.setRequestProperty("anthropic-version", "2023-06-01");
          try (OutputStream o = c.getOutputStream()) { o.write(body.getBytes(StandardCharsets.UTF_8)); }
          code = c.getResponseCode();
          InputStream in = code < 400 ? c.getInputStream() : c.getErrorStream();
          ByteArrayOutputStream bo = new ByteArrayOutputStream(); byte[] buf = new byte[8192]; int n;
          if (in != null) { while ((n = in.read(buf)) > 0) bo.write(buf, 0, n); in.close(); }
          out = bo.toString("UTF-8");
        } catch (Exception e) { code = 0; out = String.valueOf(e.getMessage()); }
        final String js = "window.__httpDone(" + id + "," + code + "," + JSONObject.quote(out) + ")";
        runOnUiThread(() -> web.evaluateJavascript(js, null));
      }).start();
    }
    /* ---------- Synchro bancaire (Enable Banking, 4.3, pré-release) ----------
       L'identifiant et la clé privée (.pem) de l'application Enable Banking de l'utilisateur, chiffrés par une clé AES du Keystore Android
       (jamais exportable ni sauvegardée), jamais renvoyés au WebView : EnableBanking.java signe chaque requête et n'appelle
       qu'api.enablebanking.com, sur une liste de chemins (aucun paiement). Réponse rendue à window.__httpDone(id, code, texte). */
    private static final String EB_ALIAS = "solde_eb_key";
    private android.content.SharedPreferences ebPrefs() { return getSharedPreferences("eb_local", MODE_PRIVATE); }
    private String[] ebCreds() {
      try {
        String v = ebPrefs().getString("k", null); if (v == null) return null; String[] p = v.split(":");
        javax.crypto.Cipher c = javax.crypto.Cipher.getInstance("AES/GCM/NoPadding");
        c.init(javax.crypto.Cipher.DECRYPT_MODE, ksKey(EB_ALIAS), new javax.crypto.spec.GCMParameterSpec(128, android.util.Base64.decode(p[0], android.util.Base64.NO_WRAP)));
        JSONObject o = new JSONObject(new String(c.doFinal(android.util.Base64.decode(p[1], android.util.Base64.NO_WRAP)), StandardCharsets.UTF_8));
        return new String[] { o.getString("a"), o.getString("k") };
      } catch (Exception e) { return null; }
    }
    /** canal de cette copie : "play" pour celle du Play Store (BuildConfig.PLAY), "pre" pour une version de test (branche autre que main, BuildConfig.PRE posé par build.gradle), sinon "". */
    @JavascriptInterface public String canal() { return BuildConfig.PLAY ? "play" : BuildConfig.PRE ? "pre" : ""; }
    @JavascriptInterface public String ebHint() { String[] c = ebCreds(); return c == null ? "" : hint(c[0]); }
    /** enregistre l'identifiant et la clé ; rend l'indice (…abcd), ou "id" / "key" si l'un est refusé */
    @JavascriptInterface public String ebSet(String appId, String pem) {
      String a = appId == null ? "" : appId.trim(); if (!EnableBanking.appIdOk(a)) return "id";
      try { EnableBanking.key(pem); } catch (Exception e) { return "key"; }
      try {
        JSONObject o = new JSONObject(); o.put("a", a); o.put("k", pem.trim());
        javax.crypto.Cipher c = javax.crypto.Cipher.getInstance("AES/GCM/NoPadding"); c.init(javax.crypto.Cipher.ENCRYPT_MODE, ksKey(EB_ALIAS));
        String v = android.util.Base64.encodeToString(c.getIV(), android.util.Base64.NO_WRAP) + ":" + android.util.Base64.encodeToString(c.doFinal(o.toString().getBytes(StandardCharsets.UTF_8)), android.util.Base64.NO_WRAP);
        ebPrefs().edit().putString("k", v).commit(); return hint(a);
      } catch (Exception e) { return "key"; }
    }
    @JavascriptInterface public void ebClear() { ebPrefs().edit().remove("k").commit(); }
    @JavascriptInterface public void ebCall(String method, String path, String body, int id) {
      new Thread(() -> {
        int code = 0; String out = "";
        try {
          if (!Net.ok(MainActivity.this, "banque")) throw new SecurityException("accès coupé"); Net.note(MainActivity.this, "banque");
          String[] c = ebCreds(); if (c == null) throw new IllegalStateException("aucune clé");
          String[] r = EnableBanking.call(c[0], EnableBanking.key(c[1]), method, path, body); code = Integer.parseInt(r[0]); out = r[1];
        } catch (Exception e) { code = 0; out = String.valueOf(e.getMessage()); }
        final String js = "window.__httpDone(" + id + "," + code + "," + JSONObject.quote(out) + ")";
        runOnUiThread(() -> web.evaluateJavascript(js, null));
      }).start();
    }
    /* Miroir PC (Miroir.java, reglages/miroir.js) : réglage propre au téléphone ; l'app envoie ses données à chaque écriture (keep).
       mirrorState relance mirSync : un appairage expiré sans PC arrête le serveur ; mirrorSet met le lien en pause ou le reprend. */
    @JavascriptInterface public String mirrorState() { runOnUiThread(MainActivity.this::mirSync); return mir().etat(mirOn()); }
    @JavascriptInterface public String mirrorSet(boolean on) { mirPrefs().edit().putBoolean("pause", !on).commit(); runOnUiThread(MainActivity.this::mirSync); return mir().etat(mirOn()); }
    @JavascriptInterface public void mirrorPut(String json) { if (mirOn()) mir().donnees(json); }
    @JavascriptInterface public String mirrorPair(boolean open) {
      if (open) { mir().appairer(); mirPrefs().edit().putBoolean("pause", false).commit(); } else mir().finAppairage();
      runOnUiThread(() -> { mirSync(); if (web != null) web.postDelayed(MainActivity.this::mirSync, Miroir.APPAIRAGE + 1000); });
      return mir().etat(mirOn());
    }
    @JavascriptInterface public String mirrorForget() { mir().oublier(); runOnUiThread(MainActivity.this::mirSync); return mir().etat(mirOn()); }
    /* données envoyées par le PC (Envoyer au téléphone), une seule fois : {t, at, pc, s}, ou "" */
    @JavascriptInterface public String mirrorTake() { return mir().prendre(); }
    /** {sha, ok} : l'empreinte de la clé qui a signé cette copie, et si c'est celle de l'auteur (SIGNER). */
    @JavascriptInterface public String signer() {
      try { String h = signerOf(MainActivity.this); JSONObject o = new JSONObject(); o.put("sha", h); o.put("ok", h.equals(SIGNER)); return o.toString(); }
      catch (Exception e) { return "{}"; }
    }
    /* Accès à Internet (Acces.java, Net.java, reglages/acces-internet.js) : l'état choisi, et le changer. Les widgets et leur alarme suivent. */
    @JavascriptInterface public String netState() { return Net.lire(MainActivity.this); }
    @JavascriptInterface public void netSet(String etat) { Net.ecrire(MainActivity.this, etat); WidgetKit.schedule(MainActivity.this, false); WidgetKit.updateAll(MainActivity.this); }
    @JavascriptInterface public void get(String url, int id) { http(url, null, id); }
    @JavascriptInterface public void post(String url, String body, int id) { http(url, body, id); }
  }
}
