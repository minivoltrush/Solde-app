package io.github.minivoltrush.solde;

import android.app.PendingIntent;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ShortcutInfo;
import android.content.pm.ShortcutManager;
import android.graphics.drawable.Icon;
import android.os.Build;
import android.service.quicksettings.Tile;
import android.service.quicksettings.TileService;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/* Tuile du volet « Solde » : ouvre la saisie rapide (QuickEntry) par-dessus l'app en cours. Aucune permission.
   Sous-titre : « Saisir un solde » (« Noter un achat » avec la carte à débit différé), ou l'heure de la dernière saisie rapide du jour. Ici aussi : les raccourcis de l'icône (appui long). */
public class QuickTile extends TileService {
  @Override public void onStartListening() {
    Tile t = getQsTile(); if (t == null) return;
    t.setState(Tile.STATE_INACTIVE); t.setLabel("Solde");
    if (Build.VERSION.SDK_INT >= 29) {
      long at = Notifs.prefs(this).getLong("quickAt", 0); boolean card = Notifs.card(this);
      java.time.LocalDateTime d = java.time.LocalDateTime.ofInstant(java.time.Instant.ofEpochMilli(at), java.time.ZoneId.systemDefault());
      t.setSubtitle(at > 0 && d.toLocalDate().equals(java.time.LocalDate.now()) ? (card ? "Noté à " : "Saisi à ") + d.getHour() + " h " + String.format("%02d", d.getMinute()) : card ? "Noter un achat" : "Saisir un solde");
    }
    t.updateTile();
  }

  @Override public void onClick() { if (isLocked()) unlockAndRun(this::open); else open(); }

  private void open() {
    Intent i = new Intent(this, QuickEntry.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    if (Build.VERSION.SDK_INT >= 34) startActivityAndCollapse(PendingIntent.getActivity(this, 30, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
    else startActivityAndCollapse(i);
  }

  static void refresh(Context c) { try { TileService.requestListeningState(c, new ComponentName(c, QuickTile.class)); } catch (Exception e) { } }

  /* Raccourcis de l'icône : « Saisir <banque> » (3 banques au plus, sinon un seul « Mettre à jour »), ou « Noter un achat » avec la carte à débit
     différé, et « Fixer la semaine ».
     Republiés seulement si les banques (id, nom) changent. */
  static void shortcuts(Context c, String json) {
    try {
      JSONObject q = new JSONObject(json); JSONArray a = q.optJSONArray("banks"); StringBuilder key = new StringBuilder(q.has("card") ? "card;" : "");
      for (int k = 0; a != null && k < a.length(); k++) key.append(a.getJSONObject(k).optString("id")).append('=').append(a.getJSONObject(k).optString("n")).append(';');
      if (key.toString().equals(Notifs.prefs(c).getString("scKey", null))) return;
      ShortcutManager sm = c.getSystemService(ShortcutManager.class); if (sm == null) return;
      List<ShortcutInfo> L = new ArrayList<>(); int rank = 0;
      Icon pen = Icon.createWithResource(c, R.drawable.ic_sc_pen), week = Icon.createWithResource(c, R.drawable.ic_sc_week);
      if (q.has("card")) L.add(new ShortcutInfo.Builder(c, "s_card").setShortLabel("Noter un achat").setLongLabel("Noter un achat").setIcon(pen).setRank(rank++)
          .setIntent(new Intent(c, QuickEntry.class).setAction(Intent.ACTION_VIEW)).build());
      else if (a != null && a.length() > 0 && a.length() <= 3) for (int k = 0; k < a.length(); k++) {
        JSONObject o = a.getJSONObject(k); String id = o.getString("id"), name = o.getString("n");
        L.add(new ShortcutInfo.Builder(c, "s_" + id).setShortLabel(name).setLongLabel("Saisir " + name).setIcon(pen).setRank(rank++)
          .setIntent(new Intent(c, QuickEntry.class).setAction(Intent.ACTION_VIEW).putExtra("bank", id)).build());
      }
      else if (a != null && a.length() > 3) L.add(new ShortcutInfo.Builder(c, "s_all").setShortLabel("Mettre à jour").setLongLabel("Saisir mes soldes").setIcon(pen).setRank(rank++)
          .setIntent(new Intent(c, QuickEntry.class).setAction(Intent.ACTION_VIEW)).build());
      L.add(new ShortcutInfo.Builder(c, "week").setShortLabel("La semaine").setLongLabel("Fixer la semaine").setIcon(week).setRank(rank)
        .setIntent(new Intent(c, MainActivity.class).setAction(Intent.ACTION_VIEW).putExtra("action", "week")).build());
      sm.setDynamicShortcuts(L);
      Notifs.prefs(c).edit().putString("scKey", key.toString()).apply();
    } catch (Exception e) { }
  }
}
