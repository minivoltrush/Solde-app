package io.github.minivoltrush.solde;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
public class NotifReceiver extends BroadcastReceiver {
  @Override public void onReceive(Context c, Intent i) {
    final PendingResult pr = goAsync();
    new Thread(() -> { try { Notifs.fire(c); } finally { pr.finish(); } }).start();
  }
}
