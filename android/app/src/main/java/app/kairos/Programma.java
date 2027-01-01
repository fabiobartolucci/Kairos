package app.kairos;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.app.WallpaperManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.os.Build;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.File;
import java.util.Calendar;

/** Programmazione di sveglie, rinvii e cambio dello sfondo di blocco (funziona anche con l'app chiusa). */
final class Programma {
    static final int RC_SV = 100, RC_SNOOZE = 200, RC_SFONDO = 300;

    static int flags() {
        return PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
    }

    static PendingIntent perRicevitore(Context c, int rc, Intent in) {
        return PendingIntent.getBroadcast(c, rc, in, flags());
    }

    static PendingIntent mostra(Context c) {
        return PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class), flags());
    }

    static JSONArray leggiSveglie(Context c) {
        try {
            String s = Store.p(c).getString("sveglie", null);
            if (s == null) return null;
            return new JSONObject(s).optJSONArray("sveglie");
        } catch (Exception e) { return null; }
    }

    static boolean contiene(JSONArray g, int d) {
        if (g == null) return false;
        for (int i = 0; i < g.length(); i++) if (g.optInt(i, -1) == d) return true;
        return false;
    }

    /** Prossimo scatto dopo "dopo". Giorni: 0 = lunedì ... 6 = domenica. -1 se nessun giorno. */
    static long prossimo(int h, int m, JSONArray g, long dopo) {
        for (int add = 0; add < 8; add++) {
            Calendar cal = Calendar.getInstance();
            cal.setTimeInMillis(dopo);
            cal.add(Calendar.DAY_OF_YEAR, add);
            cal.set(Calendar.HOUR_OF_DAY, h);
            cal.set(Calendar.MINUTE, m);
            cal.set(Calendar.SECOND, 0);
            cal.set(Calendar.MILLISECOND, 0);
            int dow = (cal.get(Calendar.DAY_OF_WEEK) + 5) % 7;
            if (cal.getTimeInMillis() > dopo && contiene(g, dow)) return cal.getTimeInMillis();
        }
        return -1;
    }

    static Intent intSveglia(Context c, int i) {
        Intent in = new Intent(c, AlarmReceiver.class);
        in.setAction("app.kairos.SVEGLIA");
        in.putExtra("i", i);
        in.putExtra("n", 0);
        return in;
    }

    /** Riprogramma le tre sveglie in base ai dati salvati. */
    static void sveglie(Context c) {
        try {
            AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
            JSONArray arr = leggiSveglie(c);
            for (int i = 0; i < 3; i++) {
                PendingIntent p = perRicevitore(c, RC_SV + i, intSveglia(c, i));
                am.cancel(p);
                if (arr == null || i >= arr.length()) continue;
                JSONObject o = arr.optJSONObject(i);
                if (o == null || !o.optBoolean("on")) continue;
                long t = prossimo(o.optInt("h"), o.optInt("m"), o.optJSONArray("g"), System.currentTimeMillis());
                if (t < 0) continue;
                am.setAlarmClock(new AlarmManager.AlarmClockInfo(t, mostra(c)), p);
            }
        } catch (Throwable e) { }
    }

    static Intent intRinvio(Context c, int i, int n) {
        Intent in = new Intent(c, AlarmReceiver.class);
        in.setAction("app.kairos.RINVIO");
        in.putExtra("i", i);
        in.putExtra("n", n);
        return in;
    }

    /** Rinvio di 5 minuti esatti. */
    static void rinvio(Context c, int i, int n) {
        try {
            AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
            long t = System.currentTimeMillis() + 5 * 60 * 1000L;
            am.setAlarmClock(new AlarmManager.AlarmClockInfo(t, mostra(c)), perRicevitore(c, RC_SNOOZE, intRinvio(c, i, n)));
        } catch (Throwable e) { }
    }

    static void annullaRinvio(Context c) {
        try {
            AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
            am.cancel(perRicevitore(c, RC_SNOOZE, intRinvio(c, 0, 0)));
        } catch (Throwable e) { }
    }

    /* ---------- sfondo di blocco: cambio con l'app chiusa ---------- */

    static int indiceSfondo(Context c) {
        SharedPreferences p = Store.p(c);
        long ts = p.getLong("ciclo_ts", 0);
        int n = p.getInt("foto_n", 0);
        if (ts <= 0 || n < 1) return -1;
        if (n < 2) return 0;
        int per = (n == 2) ? 7 : 5;
        long g = (System.currentTimeMillis() - ts) / 86400000L;
        if (g < 0) g = 0;
        if (g > 13) g = 13;
        return (int) Math.min(n - 1, g / per);
    }

    /** Programma il prossimo controllo, allineato alle 24 ore dall'inizio del ciclo. */
    static void sfondo(Context c) {
        try {
            AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
            Intent in = new Intent(c, SfondoReceiver.class);
            in.setAction("app.kairos.SFONDO");
            PendingIntent p = perRicevitore(c, RC_SFONDO, in);
            am.cancel(p);
            SharedPreferences sp = Store.p(c);
            long ts = sp.getLong("ciclo_ts", 0);
            int n = sp.getInt("foto_n", 0);
            if (ts <= 0 || n < 2) return;
            long now = System.currentTimeMillis();
            long g = (now - ts) / 86400000L;
            if (g >= 13) return;
            long t = ts + (g + 1) * 86400000L + 2000L;
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t, p);
        } catch (Throwable e) { }
    }

    /** Imposta come sfondo del blocco il collage giusto per oggi, se è cambiato. */
    static void applicaSfondo(Context c) {
        try {
            int idx = indiceSfondo(c);
            if (idx < 0) return;
            SharedPreferences sp = Store.p(c);
            if (sp.getInt("sfondo_idx", -1) == idx) return;
            File f = new File(c.getFilesDir(), "collage_" + idx + ".jpg");
            if (!f.exists()) return;
            Bitmap bm = BitmapFactory.decodeFile(f.getAbsolutePath());
            if (bm == null) return;
            WallpaperManager wm = WallpaperManager.getInstance(c);
            if (Build.VERSION.SDK_INT >= 24) wm.setBitmap(bm, null, true, WallpaperManager.FLAG_LOCK);
            bm.recycle();
            sp.edit().putInt("sfondo_idx", idx).apply();
        } catch (Throwable e) { }
    }
}
