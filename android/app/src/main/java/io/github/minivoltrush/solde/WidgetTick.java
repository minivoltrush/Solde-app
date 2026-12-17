package io.github.minivoltrush.solde;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
/* Alarme des cours des widgets « un titre » et « un compte » (posée par WidgetKit.schedule) : environ toutes les 15 minutes, téléphone
   allumé seulement ; relit les cours si c'est l'heure (WidgetKit.due : 10 min en séance, 3 h sinon) et redessine. Sans widget de cours,
   elle se retire. Non exportée : seule l'alarme de l'app la déclenche. */
public class WidgetTick extends BroadcastReceiver {
  @Override public void onReceive(Context c, Intent i) {
    final Context ac = c.getApplicationContext();
    if (!WidgetKit.hasQuoteWidgets(ac)) { WidgetKit.schedule(ac, false); return; }
    if (!WidgetKit.due(ac)) return;
    final PendingResult pr = goAsync();
    new Thread(() -> { try { if (WidgetKit.fetchQuotes(ac, 40000L)) WidgetKit.updateAll(ac); } catch (Exception e) { } finally { pr.finish(); } }).start();
  }
}
