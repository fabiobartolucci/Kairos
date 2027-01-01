package app.kairos;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ServiceInfo;
import android.content.res.AssetFileDescriptor;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.Settings;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import org.json.JSONArray;
import org.json.JSONObject;

/** Suona la sveglia (canale allarme), con fade-in, rinvio di 5 minuti (max 3) e vibrazione progressiva. */
public class AlarmService extends Service {
    static final String A_SUONA = "app.kairos.SUONA", A_STOP = "app.kairos.STOP", A_RINVIA = "app.kairos.RINVIA";
    static final String FINE = "app.kairos.ALLARME_FINE";
    static final int ID = 21;
    static final float[] BASE = {0f, 0.25f, 0.45f, 0.65f};
    static volatile boolean suona = false;

    private MediaPlayer mp;
    private final Handler h = new Handler(Looper.getMainLooper());
    private long t0;
    private int idx, n;
    private boolean rin = true, aum = true;
    private PowerManager.WakeLock wl;
    private BroadcastReceiver scr;
    static final long SUONERIA_MS = 5 * 60 * 1000L;
    private final Runnable auto = new Runnable() {
        @Override
        public void run() {
            if (!suona || !rin || n >= 3) return;
            Store.log(AlarmService.this, "5 minuti di suoneria senza tocco: rinvio automatico");
            rinvia();
        }
    };

    private final Runnable rampa = new Runnable() {
        @Override
        public void run() {
            if (mp == null) return;
            float sec = (SystemClock.elapsedRealtime() - t0) / 1000f;
            float base = aum ? BASE[Math.max(0, Math.min(3, n))] : 0f;
            float v = base + (1f - base) * Math.min(1f, sec / 15f);
            try { mp.setVolume(v, v); } catch (Throwable e) { }
            if (sec < 16f) h.postDelayed(this, 200);
        }
    };

    @Override
    public IBinder onBind(Intent i) { return null; }

    @Override
    public int onStartCommand(Intent in, int flags, int startId) {
        String a = in == null ? null : in.getAction();
        if (A_SUONA.equals(a)) {
            if (suona) return START_NOT_STICKY;
            idx = in.getIntExtra("i", 0);
            n = in.getIntExtra("n", 0);
            leggiOpzioni();
            inizia();
        } else if (A_RINVIA.equals(a)) {
            rinvia();
        } else if (A_STOP.equals(a)) {
            Programma.annullaRinvio(this);
            ferma();
            stopSelf();
        } else if (!suona) {
            stopSelf();
        }
        return START_NOT_STICKY;
    }

    private void leggiOpzioni() {
        rin = true; aum = true;
        try {
            JSONArray arr = Programma.leggiSveglie(this);
            JSONObject o = arr == null ? null : arr.optJSONObject(idx);
            if (o != null) { rin = o.optBoolean("rin", true); aum = o.optBoolean("aum", true); }
        } catch (Throwable e) { }
        if (!rin) n = 0;
    }

    private String orario() {
        try {
            JSONArray arr = Programma.leggiSveglie(this);
            JSONObject o = arr.optJSONObject(idx);
            return z2(o.optInt("h")) + ":" + z2(o.optInt("m"));
        } catch (Throwable e) { return ""; }
    }

    private static String z2(int v) { return (v < 10 ? "0" : "") + v; }

    private void inizia() {
        suona = true;
        t0 = SystemClock.elapsedRealtime();
        Store.log(this, "servizio sveglia avviato (sveglia " + (idx + 1) + ", rinvio " + n + ", rinvia " + (rin ? "sì" : "no") + ", aumento " + (aum ? "sì" : "no") + ")");
        String hhmm = orario();
        Notification nt = notifica(hhmm);
        try {
            if (Build.VERSION.SDK_INT >= 29) startForeground(ID, nt, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            else startForeground(ID, nt);
        } catch (Throwable e) { Store.log(this, "ERRORE notifica/foreground: " + e); }
        try {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            wl = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "kairos:sveglia");
            wl.acquire((rin && n < 3) ? 7 * 60 * 1000L : 60 * 60 * 1000L);
        } catch (Throwable e) { }
        /* apre la schermata del Risveglio anche se il telefono è in uso o bloccato */
        try {
            if (Build.VERSION.SDK_INT < 23 || Settings.canDrawOverlays(this)) { startActivity(intentAttivita(hhmm)); Store.log(this, "schermata Risveglio aperta"); }
            else Store.log(this, "schermata Risveglio non aperta direttamente (manca 'sopra altre app'): resta la notifica a schermo intero");
        } catch (Throwable e) { Store.log(this, "ERRORE apertura schermata: " + e); }
        suonaAudio();
        vibra();
        if (rin && n < 3) h.postDelayed(auto, SUONERIA_MS);
        /* tasto laterale: spegnere lo schermo durante la sveglia = rinvio */
        scr = new BroadcastReceiver() {
            @Override
            public void onReceive(Context c, Intent i) {
                if (suona && n < 3 && SystemClock.elapsedRealtime() - t0 > 1500) rinvia();
            }
        };
        if (rin) try { ContextCompat.registerReceiver(this, scr, new IntentFilter(Intent.ACTION_SCREEN_OFF), ContextCompat.RECEIVER_NOT_EXPORTED); } catch (Throwable e) { }
    }

    private Intent intentAttivita(String hhmm) {
        Intent ai = new Intent(this, AlarmActivity.class);
        ai.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        ai.putExtra("i", idx);
        ai.putExtra("n", n);
        ai.putExtra("hhmm", hhmm);
        ai.putExtra("rin", rin);
        return ai;
    }

    private Notification notifica(String hhmm) {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel("kairos_sveglia", "Sveglia", NotificationManager.IMPORTANCE_HIGH);
            ch.setSound(null, null);
            ch.enableVibration(false);
            nm.createNotificationChannel(ch);
        }
        int f = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
        PendingIntent fs = PendingIntent.getActivity(this, 1, intentAttivita(hhmm), f);
        Intent st = new Intent(this, AlarmService.class);
        st.setAction(A_STOP);
        PendingIntent stop = PendingIntent.getService(this, 2, st, f);
        Intent rv = new Intent(this, AlarmService.class);
        rv.setAction(A_RINVIA);
        PendingIntent rinv = PendingIntent.getService(this, 5, rv, f);
        NotificationCompat.Builder nb = new NotificationCompat.Builder(this, "kairos_sveglia")
                .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
                .setContentTitle("Kairos")
                .setContentText(hhmm)
                .setCategory(NotificationCompat.CATEGORY_ALARM)
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setOngoing(true)
                .setFullScreenIntent(fs, true)
                .setContentIntent(fs)
                .addAction(0, "Spegni", stop);
        if (rin && n < 3) nb.addAction(0, "Rinvia", rinv);
        return nb.build();
    }

    private void suonaAudio() {
        try {
            String tema = Store.p(this).getString("tema", "treno");
            AssetFileDescriptor fd = getAssets().openFd("audio/" + tema + "_sveglia.m4a");
            mp = new MediaPlayer();
            mp.setAudioAttributes(new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build());
            mp.setDataSource(fd.getFileDescriptor(), fd.getStartOffset(), fd.getLength());
            fd.close();
            mp.setLooping(true);
            float b = aum ? BASE[Math.max(0, Math.min(3, n))] : 0f;
            mp.setVolume(b, b);
            mp.prepare();
            mp.start();
            h.post(rampa);
            Store.log(this, "audio avviato (" + tema + ", volume di partenza " + Math.round(b * 100) + "%)");
        } catch (Throwable e) { Store.log(this, "ERRORE audio: " + e); }
    }

    /** Vibrazione: 10 s di solo suono, poi impulsi brevissimi che si allungano fino a diventare continui (circa 60 s). */
    private void vibra() {
        try {
            JSONArray arr = Programma.leggiSveglie(this);
            JSONObject o = arr == null ? null : arr.optJSONObject(idx);
            if (o == null || !o.optBoolean("vib")) return;
            Vibrator v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
            if (v == null || !v.hasVibrator()) return;
            AudioAttributes aa = new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build();
            if (Build.VERSION.SDK_INT >= 26) {
                int pct = Store.p(this).getInt("vib_max", 31);
                int max = Math.max(1, Math.min(255, Math.round(255f * pct / 100f)));
                int min = Math.max(1, Math.round(max * 0.15f));
                int cicli = 60;
                long[] t = new long[1 + cicli * 2 + 1];
                int[] amp = new int[t.length];
                t[0] = 10000; amp[0] = 0;
                for (int k = 0; k < cicli; k++) {
                    float f = (float) k / (cicli - 1);
                    long on = 40 + Math.round(960 * f);
                    t[1 + k * 2] = on;
                    amp[1 + k * 2] = Math.max(1, Math.round(min + (max - min) * f));
                    t[2 + k * 2] = Math.max(1, 1000 - on);
                    amp[2 + k * 2] = 0;
                }
                t[t.length - 1] = 1000; amp[t.length - 1] = max;
                if (v.hasAmplitudeControl()) v.vibrate(VibrationEffect.createWaveform(t, amp, t.length - 1), aa);
                else v.vibrate(VibrationEffect.createWaveform(t, t.length - 1), aa);
            } else {
                v.vibrate(new long[]{10000, 80, 900}, 1);
            }
        } catch (Throwable e) { Store.log(this, "ERRORE vibrazione: " + e); }
    }

    private void rinvia() {
        if (!suona || !rin) return;
        if (n >= 3) {
            Store.log(this, "tocco sull'ultima suoneria: sveglia spenta");
            Programma.annullaRinvio(this);
            ferma();
            stopSelf();
            return;
        }
        int i = idx, nn = n + 1;
        Store.log(this, "rinvio richiesto: risuona tra 5 minuti");
        ferma();
        Programma.rinvio(this, i, nn);
        stopSelf();
    }

    private void ferma() {
        boolean era = suona;
        suona = false;
        h.removeCallbacksAndMessages(null);
        try { if (mp != null) { mp.stop(); mp.release(); } } catch (Throwable e) { }
        mp = null;
        try { Vibrator v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE); if (v != null) v.cancel(); } catch (Throwable e) { }
        try { if (scr != null) unregisterReceiver(scr); } catch (Throwable e) { }
        scr = null;
        try { if (wl != null && wl.isHeld()) wl.release(); } catch (Throwable e) { }
        wl = null;
        try { sendBroadcast(new Intent(FINE).setPackage(getPackageName())); } catch (Throwable e) { }
        try { stopForeground(true); } catch (Throwable e) { }
    }

    @Override
    public void onDestroy() {
        ferma();
        super.onDestroy();
    }
}
