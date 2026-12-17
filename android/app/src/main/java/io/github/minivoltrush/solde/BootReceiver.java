package io.github.minivoltrush.solde;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
public class BootReceiver extends BroadcastReceiver {
  /* Exporté pour le démarrage : seules les diffusions du système (protégées, qu'une autre app ne peut pas envoyer) replanifient
     les notifications et l'alarme des cours des widgets. */
  @Override public void onReceive(Context c, Intent i) {
    String a = i == null ? null : i.getAction();
    if (Intent.ACTION_BOOT_COMPLETED.equals(a) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(a)) { Notifs.schedule(c); WidgetKit.schedule(c, true); }
  }
}
