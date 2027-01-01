package app.kairos;

import android.animation.ObjectAnimator;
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
import android.widget.ImageView;
import android.widget.TextView;
import androidx.core.app.NotificationCompat;
import java.io.InputStream;

/** Pallino Flottante: overlay di sistema sopra la Home e le altre app. Respira piano, si trascina, il tocco riapre Kairos. */
public class PallinoService extends Service {
    static final int ID = 41;
    private WindowManager wm;
    private ImageView pal;
    private TextView nuv;
    private WindowManager.LayoutParams lp, nlp;
    private ObjectAnimator resp;
    private int size, schermoW, schermoH;

    @Override
    public IBinder onBind(Intent i) { return null; }

    private int dp(float v) { return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics()); }

    @Override
    public int onStartCommand(Intent in, int flags, int startId) {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel("kairos_servizio", "Kairos", NotificationManager.IMPORTANCE_LOW);
            ch.setSound(null, null);
            ch.enableVibration(false);
            nm.createNotificationChannel(ch);
        }
        int f = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
        PendingIntent apri = PendingIntent.getActivity(this, 5, new Intent(this, MainActivity.class), f);
        Notification nt = new NotificationCompat.Builder(this, "kairos_servizio")
                .setSmallIcon(android.R.drawable.ic_menu_info_details)
                .setContentTitle("Kairos è con te")
                .setPriority(NotificationCompat.PRIORITY_MIN)
                .setOngoing(true)
                .setContentIntent(apri)
                .build();
        try {
            if (Build.VERSION.SDK_INT >= 34) startForeground(ID, nt, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
            else startForeground(ID, nt);
        } catch (Throwable e) { }
        boolean permesso = Build.VERSION.SDK_INT < 23 || Settings.canDrawOverlays(this);
        if (!permesso) { stopSelf(); return START_NOT_STICKY; }
        if (pal == null) crea();
        return START_STICKY;
    }

    private void crea() {
        try {
            wm = (WindowManager) getSystemService(Context.WINDOW_SERVICE);
            DisplayMetrics dm = getResources().getDisplayMetrics();
            schermoW = dm.widthPixels;
            schermoH = dm.heightPixels;
            size = dp(58);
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
            wm.addView(pal, lp);

            resp = ObjectAnimator.ofPropertyValuesHolder(pal,
                    PropertyValuesHolder.ofFloat("scaleX", 1f, 1.045f),
                    PropertyValuesHolder.ofFloat("scaleY", 1f, 1.045f),
                    PropertyValuesHolder.ofFloat("alpha", 0.9f, 1f));
            resp.setDuration(3500);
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
                                try { wm.updateViewLayout(pal, lp); } catch (Throwable x) { }
                                posNuvoletta();
                            }
                            return true;
                        }
                        case MotionEvent.ACTION_UP:
                            if (mossa) {
                                Store.p(PallinoService.this).edit().putInt("pallino_x", lp.x).putInt("pallino_y", lp.y).apply();
                            } else {
                                togliNuvoletta(true);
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
        try { if (resp != null) resp.cancel(); } catch (Throwable e) { }
        togliNuvoletta(false);
        try { if (pal != null && wm != null) wm.removeView(pal); } catch (Throwable e) { }
        pal = null;
        super.onDestroy();
    }
}
