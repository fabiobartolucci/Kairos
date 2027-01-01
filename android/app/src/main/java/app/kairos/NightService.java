package app.kairos;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.content.res.AssetFileDescriptor;
import android.media.AudioAttributes;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import androidx.core.app.NotificationCompat;

/** Viaggio notturno: 20 minuti a pieno volume, 1 minuto di dissolvenza, silenzio al 21°. Va avanti a schermo spento. */
public class NightService extends Service {
    static final String A_PLAY = "app.kairos.N_PLAY", A_PAUSA = "app.kairos.N_PAUSA", A_RIPRENDI = "app.kairos.N_RIPRENDI", A_STOP = "app.kairos.N_STOP";
    static final int ID = 31;
    static volatile String stato = "idle";

    private MediaPlayer mp;
    private final Handler h = new Handler(Looper.getMainLooper());
    private long acc, ultimo;
    private PowerManager.WakeLock wl;

    static boolean cuffie(Context c) {
        try {
            AudioManager am = (AudioManager) c.getSystemService(Context.AUDIO_SERVICE);
            AudioDeviceInfo[] ds = am.getDevices(AudioManager.GET_DEVICES_OUTPUTS);
            for (AudioDeviceInfo d : ds) {
                int t = d.getType();
                if (t == AudioDeviceInfo.TYPE_WIRED_HEADSET || t == AudioDeviceInfo.TYPE_WIRED_HEADPHONES
                        || t == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP || t == AudioDeviceInfo.TYPE_USB_HEADSET) return true;
                if (Build.VERSION.SDK_INT >= 31 && t == AudioDeviceInfo.TYPE_BLE_HEADSET) return true;
            }
        } catch (Throwable e) { }
        return false;
    }

    private final Runnable tick = new Runnable() {
        @Override
        public void run() {
            if (mp == null || !"play".equals(stato)) return;
            long now = SystemClock.elapsedRealtime();
            acc += now - ultimo;
            ultimo = now;
            float sec = acc / 1000f, v;
            if (sec < 0.3f) v = sec / 0.3f;
            else if (sec <= 1200f) v = 1f;
            else if (sec < 1260f) v = 1f - (sec - 1200f) / 60f;
            else { chiudi(); return; }
            try { mp.setVolume(v, v); } catch (Throwable e) { }
            h.postDelayed(this, 200);
        }
    };

    @Override
    public IBinder onBind(Intent i) { return null; }

    @Override
    public int onStartCommand(Intent in, int flags, int startId) {
        String a = in == null ? null : in.getAction();
        if (A_PLAY.equals(a)) {
            avvia(in.getStringExtra("tema"));
        } else if (A_PAUSA.equals(a)) {
            if ("play".equals(stato) && mp != null) {
                try { mp.pause(); } catch (Throwable e) { }
                stato = "pausa";
            }
        } else if (A_RIPRENDI.equals(a)) {
            if ("pausa".equals(stato) && mp != null) {
                try { mp.start(); } catch (Throwable e) { }
                stato = "play";
                ultimo = SystemClock.elapsedRealtime();
                h.post(tick);
            }
        } else if (A_STOP.equals(a)) {
            chiudi();
        } else if (mp == null) {
            stopSelf();
        }
        return START_NOT_STICKY;
    }

    private void avvia(String tema) {
        if (mp != null) return;
        if (tema == null || tema.length() == 0) tema = "treno";
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel("kairos_servizio", "Kairos", NotificationManager.IMPORTANCE_LOW);
            ch.setSound(null, null);
            nm.createNotificationChannel(ch);
        }
        int f = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
        Intent st = new Intent(this, NightService.class);
        st.setAction(A_STOP);
        PendingIntent stop = PendingIntent.getService(this, 3, st, f);
        PendingIntent apri = PendingIntent.getActivity(this, 4, new Intent(this, MainActivity.class), f);
        Notification nt = new NotificationCompat.Builder(this, "kairos_servizio")
                .setSmallIcon(android.R.drawable.ic_lock_silent_mode_off)
                .setContentTitle("Il tuo viaggio notturno")
                .setContentText("Kairos")
                .setOngoing(true)
                .setContentIntent(apri)
                .addAction(0, "Stop", stop)
                .build();
        try {
            if (Build.VERSION.SDK_INT >= 29) startForeground(ID, nt, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            else startForeground(ID, nt);
        } catch (Throwable e) { }
        try {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            wl = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "kairos:notte");
            wl.acquire(23 * 60 * 1000L);
        } catch (Throwable e) { }
        try {
            String versione = cuffie(this) ? "cuffie" : "speaker";
            AssetFileDescriptor fd = getAssets().openFd("audio/" + tema + "_" + versione + ".m4a");
            mp = new MediaPlayer();
            mp.setAudioAttributes(new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build());
            mp.setDataSource(fd.getFileDescriptor(), fd.getStartOffset(), fd.getLength());
            fd.close();
            mp.setLooping(true);
            mp.setVolume(0f, 0f);
            mp.prepare();
            mp.start();
            stato = "play";
            acc = 0;
            ultimo = SystemClock.elapsedRealtime();
            h.post(tick);
        } catch (Throwable e) {
            chiudi();
        }
    }

    private void chiudi() {
        stato = "idle";
        h.removeCallbacksAndMessages(null);
        try { if (mp != null) { mp.stop(); mp.release(); } } catch (Throwable e) { }
        mp = null;
        try { if (wl != null && wl.isHeld()) wl.release(); } catch (Throwable e) { }
        wl = null;
        try { stopForeground(true); } catch (Throwable e) { }
        stopSelf();
    }

    @Override
    public void onDestroy() {
        stato = "idle";
        h.removeCallbacksAndMessages(null);
        try { if (mp != null) { mp.release(); } } catch (Throwable e) { }
        mp = null;
        try { if (wl != null && wl.isHeld()) wl.release(); } catch (Throwable e) { }
        super.onDestroy();
    }
}
