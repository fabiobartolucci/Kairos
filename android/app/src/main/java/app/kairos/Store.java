package app.kairos;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

final class Store {
    static final String CANALE = "kairos_servizio2";

    static SharedPreferences p(Context c) {
        return c.getApplicationContext().getSharedPreferences("kairos", Context.MODE_PRIVATE);
    }

    /** Registro delle sveglie (ultime 60 righe): si legge dal pannello nascosto. */
    static synchronized void log(Context c, String riga) {
        try {
            SharedPreferences sp = p(c);
            String vecchio = sp.getString("log_sv", "");
            String r = new SimpleDateFormat("dd/MM HH:mm:ss", Locale.ITALY).format(new Date()) + "  " + riga;
            String[] v = (vecchio.isEmpty() ? r : vecchio + "\n" + r).split("\n");
            int da = Math.max(0, v.length - 60);
            StringBuilder sb = new StringBuilder();
            for (int i = da; i < v.length; i++) { if (sb.length() > 0) sb.append('\n'); sb.append(v[i]); }
            sp.edit().putString("log_sv", sb.toString()).apply();
        } catch (Throwable e) { }
    }

    /** Canale della notifica dei servizi: importanza minima, niente suono, niente pallino sull'icona. */
    static void canaleServizio(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        try {
            NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
            try { nm.deleteNotificationChannel("kairos_servizio"); } catch (Throwable e) { }
            NotificationChannel ch = new NotificationChannel(CANALE, "Kairos", NotificationManager.IMPORTANCE_MIN);
            ch.setSound(null, null);
            ch.enableVibration(false);
            ch.setShowBadge(false);
            ch.setLockscreenVisibility(android.app.Notification.VISIBILITY_SECRET);
            nm.createNotificationChannel(ch);
        } catch (Throwable e) { }
    }
}
