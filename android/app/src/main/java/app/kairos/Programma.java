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
    static final int RC_SV = 100, RC_SNOOZE = 200, RC_PROVA = 250, RC_SFONDO = 300;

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
                arma(c, am, t, p, "sveglia " + (i + 1));
            }
        } catch (Throwable e) { Store.log(c, "ERRORE programmazione sveglie: " + e); }
    }

    /** Registra una sveglia esatta. Se il sistema la rifiuta lo scrive nel registro e ripiega su una sveglia meno precisa. */
    static void arma(Context c, AlarmManager am, long t, PendingIntent p, String nome) {
        String quando = new java.text.SimpleDateFormat("EEE dd/MM HH:mm:ss", java.util.Locale.ITALY).format(new java.util.Date(t));
        try {
            am.setAlarmClock(new AlarmManager.AlarmClockInfo(t, mostra(c)), p);
            Store.log(c, nome + " registrata per " + quando);
        } catch (Throwable e) {
            Store.log(c, "RIFIUTATA " + nome + " (" + e.getClass().getSimpleName() + "): " + e.getMessage());
            try {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t, p);
                Store.log(c, nome + ": ripiego su sveglia non esatta per " + quando);
            } catch (Throwable e2) { Store.log(c, "ERRORE anche nel ripiego: " + e2); }
        }
    }

    /** Sveglia di prova tra 10 secondi, con le impostazioni della prima sveglia. */
    static void prova(Context c) {
        try {
            AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
            Intent in = new Intent(c, AlarmReceiver.class);
            in.setAction("app.kairos.PROVA");
            in.putExtra("i", 0);
            in.putExtra("n", 0);
            arma(c, am, System.currentTimeMillis() + 10000L, perRicevitore(c, RC_PROVA, in), "PROVA");
        } catch (Throwable e) { Store.log(c, "ERRORE prova: " + e); }
    }

    /** Testo di stato per il pannello nascosto. */
    static String stato(Context c) {
        StringBuilder sb = new StringBuilder();
        try {
            AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
            sb.append("Android ").append(Build.VERSION.RELEASE).append(" (API ").append(Build.VERSION.SDK_INT).append(")\n");
            if (Build.VERSION.SDK_INT >= 31) sb.append("Sveglie esatte consentite: ").append(am.canScheduleExactAlarms() ? "sì" : "NO").append("\n");
            android.app.NotificationManager nm = (android.app.NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
            sb.append("Notifiche: ").append(nm.areNotificationsEnabled() ? "sì" : "NO").append("\n");
            if (Build.VERSION.SDK_INT >= 34) sb.append("Schermo intero da blocco: ").append(nm.canUseFullScreenIntent() ? "sì" : "NO").append("\n");
            sb.append("Sopra altre app: ").append(Build.VERSION.SDK_INT < 23 || android.provider.Settings.canDrawOverlays(c) ? "sì" : "NO").append("\n");
            android.os.PowerManager pm = (android.os.PowerManager) c.getSystemService(Context.POWER_SERVICE);
            if (Build.VERSION.SDK_INT >= 23) sb.append("Risparmio batteria escluso: ").append(pm.isIgnoringBatteryOptimizations(c.getPackageName()) ? "sì" : "no").append("\n");
            JSONArray arr = leggiSveglie(c);
            java.text.SimpleDateFormat f = new java.text.SimpleDateFormat("EEE dd/MM HH:mm", java.util.Locale.ITALY);
            for (int i = 0; i < 3; i++) {
                JSONObject o = arr == null ? null : arr.optJSONObject(i);
                if (o == null) { sb.append("Sveglia ").append(i + 1).append(": nessun dato ricevuto dalla pagina\n"); continue; }
                sb.append("Sveglia ").append(i + 1).append(": ").append(o.optBoolean("on") ? "accesa" : "spenta");
                if (o.optBoolean("on")) {
                    long t = prossimo(o.optInt("h"), o.optInt("m"), o.optJSONArray("g"), System.currentTimeMillis());
                    sb.append(t < 0 ? ", nessun giorno scelto" : ", prossima " + f.format(new java.util.Date(t)));
                }
                sb.append(" | vib ").append(o.optBoolean("vib") ? "sì" : "no").append(", rinvia ").append(o.optBoolean("rin", true) ? "sì" : "no").append(", aumento ").append(o.optBoolean("aum", true) ? "sì" : "no").append("\n");
            }
            AlarmManager.AlarmClockInfo ai = am.getNextAlarmClock();
            sb.append("Prossima sveglia nota al sistema: ").append(ai == null ? "nessuna" : f.format(new java.util.Date(ai.getTriggerTime()))).append("\n");
            try {
                android.os.Vibrator vb = (android.os.Vibrator) c.getSystemService(Context.VIBRATOR_SERVICE);
                sb.append("Vibrazione: ").append(vb == null || !vb.hasVibrator() ? "assente" : (Build.VERSION.SDK_INT >= 26 && vb.hasAmplitudeControl() ? "intensità regolabile" : "intensità NON regolabile (solo impulsi)"));
                sb.append(", massimo ").append(Store.p(c).getInt("vib_max", 31)).append("%\n");
            } catch (Throwable e) { }
            sb.append("Tema: ").append(Store.p(c).getString("tema", "treno"));
        } catch (Throwable e) { sb.append("ERRORE: ").append(e); }
        return sb.toString();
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
            arma(c, am, t, perRicevitore(c, RC_SNOOZE, intRinvio(c, i, n)), "rinvio " + n);
        } catch (Throwable e) { Store.log(c, "ERRORE rinvio: " + e); }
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
