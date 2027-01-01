package app.kairos;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.ContextCompat;

/** Dopo un riavvio (o un aggiornamento dell'app) rimette sveglie, cambio sfondo e pallino. */
public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent in) {
        Programma.sveglie(c);
        Programma.sfondo(c);
        try {
            boolean ok = Build.VERSION.SDK_INT < 23 || Settings.canDrawOverlays(c);
            if (ok && Store.p(c).getBoolean("pallino_on", false))
                ContextCompat.startForegroundService(c, new Intent(c, PallinoService.class));
        } catch (Throwable e) { }
    }
}
