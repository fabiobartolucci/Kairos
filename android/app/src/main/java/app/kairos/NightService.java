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

    private MediaPlayer mp, nx;
    private String pathAudio;
    private float vol = 0f;
    private final Handler h = new Handler(Looper.getMainLooper());
    private long acc, ultimo;
    private PowerManager.WakeLock wl;
    private long ov = 0;                 /* ms di sovrapposizione tra una ripetizione e l'altra (0 = giunzione nel file) */
    private boolean nxAvv = false;
    private float fa = 1f, fb = 0f;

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
            vol = v;
            applicaVol();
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
                try { if (nxAvv && nx != null) nx.pause(); } catch (Throwable e) { }
                stato = "pausa";
            }
        } else if (A_RIPRENDI.equals(a)) {
            if ("pausa".equals(stato) && mp != null) {
                try { mp.start(); } catch (Throwable e) { }
                try { if (nxAvv && nx != null) nx.start(); } catch (Throwable e) { }
                stato = "play";
                ultimo = SystemClock.elapsedRealtime();
                h.post(tick);
                if (ov > 0) { h.removeCallbacks(sorveglia); h.post(sorveglia); }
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
        Store.canaleServizio(this);
        int f = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
        Intent st = new Intent(this, NightService.class);
        st.setAction(A_STOP);
        PendingIntent stop = PendingIntent.getService(this, 3, st, f);
        PendingIntent apri = PendingIntent.getActivity(this, 4, new Intent(this, MainActivity.class), f);
        Notification nt = new NotificationCompat.Builder(this, Store.CANALE)
                .setSmallIcon(android.R.drawable.ic_lock_silent_mode_off)
                .setContentTitle("Il tuo viaggio notturno")
                .setContentText("Kairos")
                .setPriority(NotificationCompat.PRIORITY_MIN)
                .setBadgeIconType(NotificationCompat.BADGE_ICON_NONE)
                .setVisibility(NotificationCompat.VISIBILITY_SECRET)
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
            pathAudio = "audio/" + tema + "_" + versione + ".m4a";
            vol = 0f;
            mp = nuovoPlayer();
            ov = "treno".equals(tema) ? 400 : 0;
            mp.start();
            if (ov > 0) preparaOv(); else collega();
            stato = "play";
            acc = 0;
            ultimo = SystemClock.elapsedRealtime();
            h.post(tick);
        } catch (Throwable e) {
            chiudi();
        }
    }

    private MediaPlayer nuovoPlayer() throws Exception {
        AssetFileDescriptor fd = getAssets().openFd(pathAudio);
        MediaPlayer m = new MediaPlayer();
        m.setAudioAttributes(new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build());
        m.setDataSource(fd.getFileDescriptor(), fd.getStartOffset(), fd.getLength());
        fd.close();
        m.setVolume(vol, vol);
        m.prepare();
        return m;
    }

    private void applicaVol() {
        try { if (mp != null) mp.setVolume(vol * fa, vol * fa); } catch (Throwable e) { }
        try { if (nx != null) nx.setVolume(vol * fb, vol * fb); } catch (Throwable e) { }
    }

    /** Sovrapposizione vera: gli ultimi `ov` ms del file si fondono con i primi `ov` ms della ripetizione successiva (potenza costante). */
    private void preparaOv() {
        try {
            nx = nuovoPlayer();
            nxAvv = false;
            fa = 1f; fb = 0f;
            applicaVol();
            mp.setOnCompletionListener(new MediaPlayer.OnCompletionListener() {
                @Override
                public void onCompletion(MediaPlayer m) { passa(); }
            });
            h.removeCallbacks(sorveglia);
            h.post(sorveglia);
        } catch (Throwable e) {
            try { if (nx != null) nx.release(); } catch (Throwable x) { }
            nx = null;
            try { mp.setLooping(true); } catch (Throwable x) { }
        }
    }

    private void passa() {
        if (nx == null || !"play".equals(stato)) return;
        MediaPlayer vecchio = mp;
        mp = nx; nx = null;
        if (!nxAvv) { try { mp.start(); } catch (Throwable e) { } }
        try { vecchio.release(); } catch (Throwable e) { }
        nxAvv = false; fa = 1f; fb = 0f;
        applicaVol();
        preparaOv();
    }

    private final Runnable sorveglia = new Runnable() {
        @Override
        public void run() {
            if (mp == null || nx == null || !"play".equals(stato)) return;
            try {
                int pos = mp.getCurrentPosition(), dur = mp.getDuration();
                long inizio = dur - ov;
                if (!nxAvv && pos >= inizio) { nx.start(); nxAvv = true; }
                if (nxAvv) {
                    float p = (pos - inizio) / (float) ov;
                    p = p < 0f ? 0f : (p > 1f ? 1f : p);
                    fa = (float) Math.cos(p * Math.PI / 2);
                    fb = (float) Math.sin(p * Math.PI / 2);
                    applicaVol();
                }
            } catch (Throwable e) { }
            h.postDelayed(this, 15);
        }
    };

    /** Due player che si passano il testimone: nessun vuoto tra una ripetizione e l'altra. */
    private void collega() {
        try {
            nx = nuovoPlayer();
            mp.setNextMediaPlayer(nx);
            mp.setOnCompletionListener(new MediaPlayer.OnCompletionListener() {
                @Override
                public void onCompletion(MediaPlayer m) {
                    try { m.release(); } catch (Throwable e) { }
                    if (nx == null) return;
                    mp = nx;
                    nx = null;
                    collega();
                }
            });
        } catch (Throwable e) {
            try { if (nx != null) nx.release(); } catch (Throwable x) { }
            nx = null;
            try { mp.setLooping(true); } catch (Throwable x) { }
        }
    }

    private void chiudi() {
        stato = "idle";
        h.removeCallbacksAndMessages(null);
        try { if (mp != null) { mp.stop(); mp.release(); } } catch (Throwable e) { }
        mp = null;
        try { if (nx != null) nx.release(); } catch (Throwable e) { }
        nx = null;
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
        try { if (nx != null) nx.release(); } catch (Throwable e) { }
        nx = null;
        try { if (wl != null && wl.isHeld()) wl.release(); } catch (Throwable e) { }
        super.onDestroy();
    }
}
