package io.github.minivoltrush.solde;

import android.app.backup.BackupAgent;
import android.app.backup.BackupDataInput;
import android.app.backup.BackupDataOutput;
import android.app.backup.FullBackupDataOutput;
import android.os.Build;
import android.os.ParcelFileDescriptor;
import java.io.IOException;

/* La sauvegarde automatique d'Android (compte Google) : rien n'y est remis quand l'accès « copie » est coupé. Le passage direct d'un ancien
   téléphone à un nouveau, voulu et sans serveur, reste possible (Android 9 et plus le distingue). */
public class Copie extends BackupAgent {
  @Override public void onFullBackup(FullBackupDataOutput out) throws IOException {
    boolean direct = Build.VERSION.SDK_INT >= 28 && (out.getTransportFlags() & FLAG_DEVICE_TO_DEVICE_TRANSFER) != 0;
    if (!direct && !Net.ok(this, "copie")) return;
    super.onFullBackup(out);
  }
  @Override public void onBackup(ParcelFileDescriptor a, BackupDataOutput b, ParcelFileDescriptor c) { }
  @Override public void onRestore(BackupDataInput a, int v, ParcelFileDescriptor b) { }
}
