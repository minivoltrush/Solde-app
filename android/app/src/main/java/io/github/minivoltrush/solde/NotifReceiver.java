package io.github.minivoltrush.solde;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
/* les deux alarmes de l'app : la notification du jour (et les alertes de cours), à l'heure choisie ; « volet », chaque nuit, pour le reste à
   vivre gardé dans le volet (Volet.java) */
public class NotifReceiver extends BroadcastReceiver {
  @Override public void onReceive(Context c, Intent i) {
    if (i != null && "volet".equals(i.getAction())) { Volet.sync(c, false); return; }
    final PendingResult pr = goAsync();
    new Thread(() -> { try { Notifs.fire(c); } finally { pr.finish(); } }).start();
  }
}
