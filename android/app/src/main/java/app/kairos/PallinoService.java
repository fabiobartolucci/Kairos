package app.kairos;

import android.animation.ObjectAnimator;
import android.app.AppOpsManager;
import android.app.usage.UsageEvents;
import android.app.usage.UsageStatsManager;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.animation.PropertyValuesHolder;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.IBinder;
import android.provider.Settings;
import android.util.DisplayMetrics;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.view.animation.AccelerateDecelerateInterpolator;
import android.view.animation.AccelerateInterpolator;
import android.view.animation.DecelerateInterpolator;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.TextView;
import androidx.core.app.NotificationCompat;
import java.io.InputStream;

/** Pallino Flottante: overlay di sistema sopra la Home e le altre app. Respira piano, si trascina, il tocco riapre Kairos. */
public class PallinoService extends Service {
    static final int ID = 41;
    private WindowManager wm;
    private ImageView pal;
    private FrameLayout raiz;      /* contenitore: porta implosione/emersione, il respiro resta su pal */
    private long tacitoFinoA = 0;
    private TextView nuv;
    private WindowManager.LayoutParams lp, nlp;
    private ObjectAnimator resp;
    private int size, schermoW, schermoH;
    private final Handler h = new Handler(Looper.getMainLooper());
    private String primoPiano = null, launcher = null;
    private long ultimaQuery = 0;
    private boolean visibile = true;

    /** Il permesso "Accesso ai dati di utilizzo" serve per sapere quale app è davanti. */
    static boolean usoOk(Context c) {
        try {
            AppOpsManager ao = (AppOpsManager) c.getSystemService(Context.APP_OPS_SERVICE);
            int m = ao.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, android.os.Process.myUid(), c.getPackageName());
            return m == AppOpsManager.MODE_ALLOWED;
        } catch (Throwable e) { return false; }
    }

    private String trovaLauncher() {
        try {
            Intent i = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME);
            ResolveInfo ri = getPackageManager().resolveActivity(i, PackageManager.MATCH_DEFAULT_ONLY);
            return ri == null || ri.activityInfo == null ? null : ri.activityInfo.packageName;
        } catch (Throwable e) { return null; }
    }

    private final Runnable controllo = new Runnable() {
        @Override
        public void run() {
            try { aggiornaVisibilita(); } catch (Throwable e) { }
            h.postDelayed(this, 500);
        }
    };

    /** Il pallino vive solo sulla Home del telefono: si nasconde in Kairos e in ogni altra app. */
    private void aggiornaVisibilita() {
        if (pal == null || raiz == null) return;
        boolean v = false;
        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        boolean acceso = pm == null || pm.isInteractive();
        if (acceso && usoOk(this)) {
            if (launcher == null) launcher = trovaLauncher();
            UsageStatsManager us = (UsageStatsManager) getSystemService(Context.USAGE_STATS_SERVICE);
            long now = System.currentTimeMillis();
            long da = ultimaQuery == 0 ? now - 3L * 3600000L : ultimaQuery - 1500;
            UsageEvents ev = us.queryEvents(da, now);
            UsageEvents.Event e = new UsageEvents.Event();
            while (ev != null && ev.hasNextEvent()) {
                ev.getNextEvent(e);
                int t = e.getEventType();
                if (t == UsageEvents.Event.MOVE_TO_FOREGROUND) primoPiano = e.getPackageName();
            }
            ultimaQuery = now;
            v = launcher != null && launcher.equals(primoPiano);
        }
        if (System.currentTimeMillis() < tacitoFinoA) v = false;
        imposta(v);
    }

    /** Sparisce implodendo (0,5 s), riappare riemergendo piano (1 s). */
    private void imposta(boolean v) {
        if (raiz == null || v == visibile) return;
        visibile = v;
        if (nuv != null) nuv.setVisibility(v ? View.VISIBLE : View.GONE);
        try {
            raiz.animate().cancel();
            if (v) {
                raiz.setScaleX(0f); raiz.setScaleY(0f); raiz.setAlpha(0f);
                raiz.setVisibility(View.VISIBLE);
                try { if (resp != null) resp.resume(); } catch (Throwable x) { }
                raiz.animate().scaleX(1f).scaleY(1f).alpha(1f).setDuration(1000)
                        .setInterpolator(new DecelerateInterpolator(1.6f)).start();
            } else {
                raiz.animate().scaleX(0f).scaleY(0f).alpha(0f).setDuration(500)
                        .setInterpolator(new AccelerateInterpolator(1.6f))
                        .withEndAction(new Runnable() {
                            @Override
                            public void run() {
                                if (!visibile && raiz != null) {
                                    raiz.setVisibility(View.GONE);
                                    try { if (resp != null) resp.pause(); } catch (Throwable x) { }
                                }
                            }
                        }).start();
            }
        } catch (Throwable x) {
            raiz.setVisibility(v ? View.VISIBLE : View.GONE);
        }
    }

    @Override
    public IBinder onBind(Intent i) { return null; }

    private int dp(float v) { return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics()); }

    @Override
    public int onStartCommand(Intent in, int flags, int startId) {
        Store.canaleServizio(this);
        int f = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
        PendingIntent apri = PendingIntent.getActivity(this, 5, new Intent(this, MainActivity.class), f);
        Notification nt = new NotificationCompat.Builder(this, Store.CANALE)
                .setSmallIcon(android.R.drawable.ic_menu_info_details)
                .setContentTitle("Kairos è con te")
                .setPriority(NotificationCompat.PRIORITY_MIN)
                .setBadgeIconType(NotificationCompat.BADGE_ICON_NONE)
                .setVisibility(NotificationCompat.VISIBILITY_SECRET)
                .setOngoing(true)
                .setContentIntent(apri)
                .build();
        try {
            if (Build.VERSION.SDK_INT >= 34) startForeground(ID, nt, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
            else startForeground(ID, nt);
        } catch (Throwable e) { }
        boolean permesso = Build.VERSION.SDK_INT < 23 || Settings.canDrawOverlays(this);
        if (!permesso) { stopSelf(); return START_NOT_STICKY; }
        if (pal == null) { crea(); h.removeCallbacks(controllo); h.post(controllo); }
        return START_STICKY;
    }

    private void crea() {
        try {
            wm = (WindowManager) getSystemService(Context.WINDOW_SERVICE);
            DisplayMetrics dm = getResources().getDisplayMetrics();
            schermoW = dm.widthPixels;
            schermoH = dm.heightPixels;
            size = dp(48);
            SharedPreferences sp = Store.p(this);

            pal = new ImageView(this);
            try {
                InputStream is = getAssets().open("pallino.png");
                Bitmap bm = BitmapFactory.decodeStream(is);
                is.close();
                pal.setImageBitmap(bm);
            } catch (Throwable e) { }
            pal.setScaleType(ImageView.ScaleType.FIT_CENTER);

            int tipo = Build.VERSION.SDK_INT >= 26 ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY : WindowManager.LayoutParams.TYPE_PHONE;
            int fl = WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS;
            lp = new WindowManager.LayoutParams(size, size, tipo, fl, PixelFormat.TRANSLUCENT);
            lp.gravity = Gravity.TOP | Gravity.START;
            lp.x = sp.getInt("pallino_x", schermoW - size - dp(22));
            lp.y = sp.getInt("pallino_y", (int) (schermoH * 0.62f));
            limita();
            raiz = new FrameLayout(this);
            raiz.addView(pal, new FrameLayout.LayoutParams(-1, -1));
            raiz.setVisibility(View.GONE);
            visibile = false;
            wm.addView(raiz, lp);

            resp = ObjectAnimator.ofPropertyValuesHolder(pal,
                    PropertyValuesHolder.ofFloat("scaleX", 0.86f, 0.98f),
                    PropertyValuesHolder.ofFloat("scaleY", 0.86f, 0.98f),
                    PropertyValuesHolder.ofFloat("alpha", 0.78f, 1f));
            resp.setDuration(2800);
            resp.setRepeatCount(ObjectAnimator.INFINITE);
            resp.setRepeatMode(ObjectAnimator.REVERSE);
            resp.setInterpolator(new AccelerateDecelerateInterpolator());
            resp.start();

            pal.setOnTouchListener(new View.OnTouchListener() {
                float dx, dy;
                int sx, sy;
                boolean mossa;
                @Override
                public boolean onTouch(View v, MotionEvent e) {
                    switch (e.getActionMasked()) {
                        case MotionEvent.ACTION_DOWN:
                            dx = e.getRawX(); dy = e.getRawY(); sx = lp.x; sy = lp.y; mossa = false;
                            return true;
                        case MotionEvent.ACTION_MOVE: {
                            float ax = e.getRawX() - dx, ay = e.getRawY() - dy;
                            if (!mossa && Math.hypot(ax, ay) > dp(10)) mossa = true;
                            if (mossa) {
                                lp.x = (int) (sx + ax);
                                lp.y = (int) (sy + ay);
                                limita();
                                try { wm.updateViewLayout(raiz, lp); } catch (Throwable x) { }
                                posNuvoletta();
                            }
                            return true;
                        }
                        case MotionEvent.ACTION_UP:
                            if (mossa) {
                                Store.p(PallinoService.this).edit().putInt("pallino_x", lp.x).putInt("pallino_y", lp.y).apply();
                            } else {
                                togliNuvoletta(true);
                                tacitoFinoA = System.currentTimeMillis() + 3000;
                                imposta(false);
                                apriKairos();
                            }
                            return true;
                        case MotionEvent.ACTION_CANCEL:
                            return true;
                    }
                    return false;
                }
            });

            if (!sp.getBoolean("nuvoletta_vista", false)) creaNuvoletta();
        } catch (Throwable e) { }
    }

    private void limita() {
        lp.x = Math.max(0, Math.min(schermoW - size, lp.x));
        lp.y = Math.max(0, Math.min(schermoH - size, lp.y));
    }

    private void creaNuvoletta() {
        try {
            nuv = new TextView(this);
            nuv.setText("Ogni volta che avrai bisogno di me sarò qui per te");
            nuv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
            nuv.setTextColor(Color.argb(235, 227, 233, 239));
            nuv.setPadding(dp(14), dp(10), dp(14), dp(10));
            GradientDrawable g = new GradientDrawable();
            g.setColor(Color.argb(210, 37, 49, 66));
            g.setCornerRadius(dp(16));
            nuv.setBackground(g);
            int tipo = Build.VERSION.SDK_INT >= 26 ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY : WindowManager.LayoutParams.TYPE_PHONE;
            nlp = new WindowManager.LayoutParams(dp(210), WindowManager.LayoutParams.WRAP_CONTENT, tipo,
                    WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
                    PixelFormat.TRANSLUCENT);
            nlp.gravity = Gravity.TOP | Gravity.START;
            posNuvoletta();
            nuv.setVisibility(visibile ? View.VISIBLE : View.GONE);
            wm.addView(nuv, nlp);
        } catch (Throwable e) { nuv = null; }
    }

    private void posNuvoletta() {
        if (nuv == null || nlp == null) return;
        nlp.x = Math.max(dp(8), Math.min(schermoW - dp(218), lp.x + size - dp(210)));
        nlp.y = Math.max(dp(8), lp.y - dp(70));
        try { wm.updateViewLayout(nuv, nlp); } catch (Throwable e) { }
    }

    private void togliNuvoletta(boolean segna) {
        if (segna) Store.p(this).edit().putBoolean("nuvoletta_vista", true).apply();
        try { if (nuv != null) wm.removeView(nuv); } catch (Throwable e) { }
        nuv = null;
    }

    private void apriKairos() {
        try {
            Intent i = new Intent(this, MainActivity.class);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            startActivity(i);
        } catch (Throwable e) { }
    }

    @Override
    public void onDestroy() {
        h.removeCallbacksAndMessages(null);
        try { if (resp != null) resp.cancel(); } catch (Throwable e) { }
        togliNuvoletta(false);
        try { if (raiz != null && wm != null) { raiz.animate().cancel(); wm.removeView(raiz); } } catch (Throwable e) { }
        raiz = null;
        pal = null;
        super.onDestroy();
    }
}
