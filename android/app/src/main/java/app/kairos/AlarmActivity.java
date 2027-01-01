package app.kairos;

import android.app.Activity;
import android.content.BroadcastReceiver;
import android.animation.ObjectAnimator;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Typeface;
import android.os.Build;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.animation.AccelerateDecelerateInterpolator;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import androidx.core.content.ContextCompat;

/** Risveglio: sopra il blocco, fondo blu notte. X verso l'alto = spegni; tocco altrove o tasto volume = rinvio. */
public class AlarmActivity extends Activity {
    private TextView ora, suggerimento;
    private BroadcastReceiver fine;
    private int n;
    private boolean rin = true;
    private ObjectAnimator suX;

    static class XView extends View {
        final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        XView(Context c) { super(c); }
        @Override
        protected void onDraw(Canvas c) {
            float w = getWidth(), h = getHeight(), d = getResources().getDisplayMetrics().density;
            p.setStyle(Paint.Style.FILL);
            p.setColor(0xFF101B29);
            c.drawCircle(w / 2, h / 2, w / 2 - d, p);
            p.setStyle(Paint.Style.STROKE);
            p.setStrokeWidth(d);
            p.setColor(Color.argb(178, 227, 233, 239));
            c.drawCircle(w / 2, h / 2, w / 2 - d, p);
            p.setStrokeWidth(1.3f * d);
            p.setStrokeCap(Paint.Cap.ROUND);
            p.setColor(Color.argb(230, 227, 233, 239));
            float a = w * 0.17f;
            c.drawLine(w / 2 - a, h / 2 - a, w / 2 + a, h / 2 + a, p);
            c.drawLine(w / 2 + a, h / 2 - a, w / 2 - a, h / 2 + a, p);
        }
    }

    private float dp(float v) { return TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics()); }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        if (Build.VERSION.SDK_INT >= 27) { setShowWhenLocked(true); setTurnScreenOn(true); }
        else getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON | WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().setStatusBarColor(0xFF0D1621);
        getWindow().setNavigationBarColor(0xFF0D1621);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(0xFF0D1621);

        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setGravity(Gravity.CENTER);
        ora = new TextView(this);
        ora.setTextSize(TypedValue.COMPLEX_UNIT_SP, 72);
        ora.setTypeface(Typeface.create("sans-serif-light", Typeface.NORMAL));
        ora.setTextColor(Color.argb(224, 227, 233, 239));
        ora.setLetterSpacing(0.03f);
        ora.setGravity(Gravity.CENTER);
        col.addView(ora, new LinearLayout.LayoutParams(-1, -2));
        root.addView(col, new FrameLayout.LayoutParams(-1, -1));

        final XView x = new XView(this);
        FrameLayout.LayoutParams xl = new FrameLayout.LayoutParams((int) dp(68), (int) dp(68), Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL);
        xl.bottomMargin = (int) dp(70);
        root.addView(x, xl);
        final TextView lab = new TextView(this);
        lab.setText("Interrompi");
        lab.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        lab.setTypeface(Typeface.create("sans-serif-light", Typeface.NORMAL));
        lab.setTextColor(Color.argb(255, 227, 233, 239));
        lab.setLetterSpacing(0.08f);
        lab.setGravity(Gravity.CENTER);
        lab.setAlpha(0f);
        FrameLayout.LayoutParams ll = new FrameLayout.LayoutParams(-2, -2, Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL);
        ll.bottomMargin = (int) dp(70 + 68 + 14);
        root.addView(lab, ll);
        setContentView(root);
        /* la X sale e scende piano: suggerisce il gesto senza testo */
        final ObjectAnimator su = ObjectAnimator.ofFloat(x, "translationY", 0f, -dp(8));
        su.setDuration(800);
        su.setRepeatCount(ObjectAnimator.INFINITE);
        su.setRepeatMode(ObjectAnimator.REVERSE);
        su.setInterpolator(new AccelerateDecelerateInterpolator());
        su.start();
        suX = su;

        x.setOnTouchListener(new View.OnTouchListener() {
            float y0, dy;
            @Override
            public boolean onTouch(View v, MotionEvent e) {
                switch (e.getActionMasked()) {
                    case MotionEvent.ACTION_DOWN:
                        su.cancel();
                        y0 = e.getRawY(); dy = 0; v.setTranslationY(0); return true;
                    case MotionEvent.ACTION_MOVE:
                        dy = Math.min(0, e.getRawY() - y0);
                        v.setTranslationY(dy);
                        v.setAlpha(Math.max(0.15f, 1f + dy / (getResources().getDisplayMetrics().heightPixels * 0.5f)));
                        lab.setTranslationY(dy);
                        lab.setAlpha(Math.max(0f, Math.min(1f, -dy / (getResources().getDisplayMetrics().heightPixels * 0.33f))));
                        return true;
                    case MotionEvent.ACTION_UP:
                    case MotionEvent.ACTION_CANCEL:
                        if (-dy > getResources().getDisplayMetrics().heightPixels * 0.33f) {
                            spegni();
                        } else {
                            lab.animate().alpha(0f).translationY(0).setDuration(250).start();
                            v.animate().translationY(0).alpha(1f).setDuration(300).withEndAction(new Runnable() {
                                @Override public void run() { su.start(); }
                            }).start();
                        }
                        return true;
                }
                return false;
            }
        });
        root.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) { rinvia(); }
        });

        fine = new BroadcastReceiver() {
            @Override
            public void onReceive(Context c, Intent i) { finish(); }
        };
        ContextCompat.registerReceiver(this, fine, new IntentFilter(AlarmService.FINE), ContextCompat.RECEIVER_NOT_EXPORTED);
        mostra(getIntent());
    }

    @Override
    protected void onNewIntent(Intent in) {
        super.onNewIntent(in);
        setIntent(in);
        mostra(in);
    }

    private void mostra(Intent in) {
        n = in.getIntExtra("n", 0);
        rin = in.getBooleanExtra("rin", true);
        String t = in.getStringExtra("hhmm");
        ora.setText(t == null ? "" : t);
    }

    private void spegni() {
        Intent s = new Intent(this, AlarmService.class);
        s.setAction(AlarmService.A_STOP);
        try { startService(s); } catch (Throwable e) { }
        finish();
    }

    private void rinvia() {
        if (!rin) return;
        Intent s = new Intent(this, AlarmService.class);
        s.setAction(AlarmService.A_RINVIA);
        try { startService(s); } catch (Throwable e) { }
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent e) {
        int k = e.getKeyCode();
        if (k == KeyEvent.KEYCODE_VOLUME_UP || k == KeyEvent.KEYCODE_VOLUME_DOWN || k == KeyEvent.KEYCODE_POWER) {
            if (e.getAction() == KeyEvent.ACTION_DOWN && e.getRepeatCount() == 0 && n < 3) rinvia();
            return true;
        }
        return super.dispatchKeyEvent(e);
    }

    @Override
    public void onBackPressed() { /* nessuna uscita con il tasto indietro: si spegne con la X */ }

    @Override
    protected void onDestroy() {
        try { unregisterReceiver(fine); } catch (Throwable e) { }
        super.onDestroy();
    }
}
