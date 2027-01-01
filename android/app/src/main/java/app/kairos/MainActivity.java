package app.kairos;

import android.Manifest;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.provider.MediaStore;
import android.provider.Settings;
import androidx.core.content.ContextCompat;
import java.io.FileOutputStream;
import java.util.ArrayList;
import java.util.List;
import androidx.core.content.FileProvider;
import java.io.File;
import android.app.WallpaperManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.util.Base64;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

public class MainActivity extends Activity {
    static final String HOST = "fabiobartolucci.github.io";
    static final String URL = "https://fabiobartolucci.github.io/Kairos/kairos.html";
    static final int REQ_FILE = 11, REQ_MIC = 12, REQ_CAM = 13, REQ_PERM = 14, REQ_OVL = 15, REQ_USO = 16;

    private WebView web;
    private ValueCallback<Uri[]> fileCb;
    private PermissionRequest micReq;
    private Uri camUri;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().setStatusBarColor(0xFF142130);
        getWindow().setNavigationBarColor(0xFF142130);
        web = new WebView(this);
        web.setBackgroundColor(0xFF142130);
        setContentView(web, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setUserAgentString(s.getUserAgentString() + " KairosApp/1");

        web.addJavascriptInterface(new Ponte(), "KairosNative");

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (HOST.equals(u.getHost())) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception e) { }
                return true;
            }
            @Override
            public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (r.isForMainFrame()) v.loadUrl("file:///android_asset/offline.html");
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(final PermissionRequest req) {
                runOnUiThread(() -> {
                    boolean mic = false;
                    for (String r : req.getResources()) if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r)) mic = true;
                    if (!mic) { req.deny(); return; }
                    if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                        req.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
                    } else {
                        micReq = req;
                        requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, REQ_MIC);
                    }
                });
            }
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (fileCb != null) fileCb.onReceiveValue(null);
                fileCb = cb;
                try {
                    if (p.isCaptureEnabled()) {
                        try {
                            File dir = new File(getCacheDir(), "foto"); dir.mkdirs();
                            File f = File.createTempFile("scatto", ".jpg", dir);
                            camUri = FileProvider.getUriForFile(MainActivity.this, getPackageName() + ".fp", f);
                            Intent ci = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
                            ci.putExtra(MediaStore.EXTRA_OUTPUT, camUri);
                            ci.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
                            startActivityForResult(ci, REQ_CAM);
                            return true;
                        } catch (Exception ce) { camUri = null; }
                    }
                    startActivityForResult(p.createIntent(), REQ_FILE);
                } catch (Exception e) {
                    fileCb = null;
                    return false;
                }
                return true;
            }
        });

        web.loadUrl(URL);
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] res) {
        if (code == REQ_PERM) { passoOverlay(); return; }
        if (code == REQ_MIC && micReq != null) {
            if (res.length > 0 && res[0] == PackageManager.PERMISSION_GRANTED)
                micReq.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
            else micReq.deny();
            micReq = null;
        }
    }

    @Override
    protected void onActivityResult(int code, int res, Intent data) {
        if (code == REQ_OVL) { passoUso(); return; }
        if (code == REQ_USO) { fineSequenza(); return; }
        if (code == REQ_CAM && fileCb != null) {
            Uri u = camUri; camUri = null;
            fileCb.onReceiveValue(res == RESULT_OK && u != null ? new Uri[]{u} : null);
            fileCb = null;
            return;
        }
        if (code == REQ_FILE && fileCb != null) {
            fileCb.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(res, data));
            fileCb = null;
        }
    }

    /* ---------- permessi: tutti alla prima apertura, in sequenza ---------- */
    boolean overlayOk() { return Build.VERSION.SDK_INT < 23 || Settings.canDrawOverlays(this); }

    void avviaSequenzaPermessi() {
        if (Store.p(this).getBoolean("perm_v2", false)) return;
        List<String> l = new ArrayList<String>();
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) l.add(Manifest.permission.RECORD_AUDIO);
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) l.add("android.permission.POST_NOTIFICATIONS");
        if (!l.isEmpty()) { requestPermissions(l.toArray(new String[0]), REQ_PERM); return; }
        passoOverlay();
    }

    void passoOverlay() {
        if (!overlayOk()) {
            try {
                startActivityForResult(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getPackageName())), REQ_OVL);
                return;
            } catch (Throwable e) { }
        }
        passoUso();
    }

    /** Terza schermata: "Accesso ai dati di utilizzo", per mostrare il pallino solo sulla Home. */
    void passoUso() {
        if (!PallinoService.usoOk(this)) {
            try {
                Intent i = new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS);
                if (Build.VERSION.SDK_INT >= 29) i.setData(Uri.parse("package:" + getPackageName()));
                startActivityForResult(i, REQ_USO);
                return;
            } catch (Throwable e) {
                try { startActivityForResult(new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS), REQ_USO); return; } catch (Throwable e2) { }
            }
        }
        fineSequenza();
    }

    void fineSequenza() {
        Store.p(this).edit().putBoolean("perm_v2", true).apply();
        avviaPallinoSeServe();
    }

    void avviaPallinoSeServe() {
        try {
            if (Store.p(this).getBoolean("pallino_on", false) && overlayOk())
                ContextCompat.startForegroundService(this, new Intent(this, PallinoService.class));
        } catch (Throwable e) { }
    }

    @Override
    protected void onResume() {
        super.onResume();
        avviaPallinoSeServe();
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack(); else super.onBackPressed();
    }

    void comandoNotte(String azione, String tema) {
        try {
            Intent i = new Intent(this, NightService.class);
            i.setAction(azione);
            if (tema != null) i.putExtra("tema", tema);
            if (NightService.A_PLAY.equals(azione)) ContextCompat.startForegroundService(this, i);
            else startService(i);
        } catch (Throwable e) { }
    }

    /** Ponte verso la pagina: window.KairosNative */
    class Ponte {
        @JavascriptInterface
        public void colore(final int r, final int g, final int b) {
            runOnUiThread(() -> {
                int c = Color.rgb(r, g, b);
                getWindow().setStatusBarColor(c);
                getWindow().setNavigationBarColor(c);
            });
        }

        @JavascriptInterface
        public void vibra(long ms) {
            try {
                Vibrator v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
                if (v == null) return;
                if (Build.VERSION.SDK_INT >= 26) v.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE));
                else v.vibrate(ms);
            } catch (Exception e) { }
        }

        @JavascriptInterface
        public void vibraStop() {
            try {
                Vibrator v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
                if (v != null) v.cancel();
            } catch (Exception e) { }
        }

        /** Imposta il collage come sfondo della SOLA schermata di blocco. Ritorna "ok" o un messaggio d'errore. */
        @JavascriptInterface
        public String impostaBlocco(String base64Jpeg) {
            try {
                if (Build.VERSION.SDK_INT < 24) return "Android troppo vecchio";
                WallpaperManager wm = WallpaperManager.getInstance(MainActivity.this);
                if (!wm.isWallpaperSupported()) return "sfondi non supportati";
                if (Build.VERSION.SDK_INT >= 24 && !wm.isSetWallpaperAllowed()) return "impostazione sfondo non consentita";
                byte[] d = Base64.decode(base64Jpeg, Base64.DEFAULT);
                Bitmap bm = BitmapFactory.decodeByteArray(d, 0, d.length);
                if (bm == null) return "immagine non leggibile";
                wm.setBitmap(bm, null, true, WallpaperManager.FLAG_LOCK);
                bm.recycle();
                return "ok";
            } catch (Throwable e) { return "errore: " + e.getClass().getSimpleName() + " " + e.getMessage(); }
        }

        /** Svuota lo slot dello sfondo di blocco: il blocco ricade sullo sfondo della Home. */
        @JavascriptInterface
        public String svuotaBlocco() {
            try {
                if (Build.VERSION.SDK_INT < 24) return "Android troppo vecchio";
                WallpaperManager.getInstance(MainActivity.this).clear(WallpaperManager.FLAG_LOCK);
                return "ok";
            } catch (Throwable e) { return "errore: " + e.getClass().getSimpleName() + " " + e.getMessage(); }
        }

        @JavascriptInterface
        public String versione() { return "1.3"; }

        /* ----- diagnostica sveglie (pannello nascosto) ----- */
        @JavascriptInterface
        public String statoSveglie() { return Programma.stato(MainActivity.this); }

        @JavascriptInterface
        public void provaSveglia() { Programma.prova(MainActivity.this); }

        @JavascriptInterface
        public String logSveglie() { return Store.p(MainActivity.this).getString("log_sv", ""); }

        @JavascriptInterface
        public void impostaVibMax(int pct) { Store.p(MainActivity.this).edit().putInt("vib_max", Math.max(5, Math.min(100, pct))).apply(); }

        @JavascriptInterface
        public int vibMax() { return Store.p(MainActivity.this).getInt("vib_max", 31); }

        /** Prova: 2 secondi continui all'intensità massima scelta. */
        @JavascriptInterface
        public void provaVibrazione() {
            try {
                android.os.Vibrator v = (android.os.Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
                if (v == null || !v.hasVibrator()) return;
                int max = Math.max(1, Math.min(255, Math.round(255f * vibMax() / 100f)));
                if (Build.VERSION.SDK_INT >= 26) {
                    if (v.hasAmplitudeControl()) v.vibrate(android.os.VibrationEffect.createOneShot(2000, max));
                    else v.vibrate(android.os.VibrationEffect.createOneShot(2000, android.os.VibrationEffect.DEFAULT_AMPLITUDE));
                } else v.vibrate(2000);
            } catch (Throwable e) { }
        }

        @JavascriptInterface
        public void logPulisci() { Store.p(MainActivity.this).edit().remove("log_sv").apply(); }

        /* ----- permessi alla prima apertura ----- */
        @JavascriptInterface
        public void chiediPermessi() {
            runOnUiThread(() -> { try { avviaSequenzaPermessi(); } catch (Throwable e) { } });
        }

        /* ----- pallino flottante: attivo dopo il rito, spento al reset ----- */
        @JavascriptInterface
        public void pallino(final boolean on) {
            Store.p(MainActivity.this).edit().putBoolean("pallino_on", on).apply();
            runOnUiThread(() -> {
                try {
                    if (on) avviaPallinoSeServe();
                    else stopService(new Intent(MainActivity.this, PallinoService.class));
                } catch (Throwable e) { }
            });
        }

        /* ----- sveglie e tema sonoro ----- */
        @JavascriptInterface
        public void salvaSveglie(String json) {
            Store.p(MainActivity.this).edit().putString("sveglie", json).apply();
            Programma.sveglie(MainActivity.this);
        }

        @JavascriptInterface
        public void impostaTema(String tema) {
            Store.p(MainActivity.this).edit().putString("tema", tema).apply();
        }

        /* ----- viaggio notturno (servizio in primo piano) ----- */
        @JavascriptInterface
        public void notteAvvia(String tema) { comandoNotte(NightService.A_PLAY, tema); }

        @JavascriptInterface
        public void nottePausa() { comandoNotte(NightService.A_PAUSA, null); }

        @JavascriptInterface
        public void notteRiprendi() { comandoNotte(NightService.A_RIPRENDI, null); }

        @JavascriptInterface
        public void notteStop() { comandoNotte(NightService.A_STOP, null); }

        @JavascriptInterface
        public String notteStato() { return NightService.stato; }

        /* ----- sfondo di blocco con l'app chiusa ----- */
        @JavascriptInterface
        public String salvaCollage(int idx, String base64Jpeg) {
            try {
                byte[] d = Base64.decode(base64Jpeg, Base64.DEFAULT);
                FileOutputStream o = new FileOutputStream(new File(getFilesDir(), "collage_" + idx + ".jpg"));
                o.write(d);
                o.close();
                return "ok";
            } catch (Throwable e) { return "errore: " + e.getClass().getSimpleName(); }
        }

        @JavascriptInterface
        public void programmaSfondo(long tsInizio, int nFoto) {
            Store.p(MainActivity.this).edit().putLong("ciclo_ts", tsInizio).putInt("foto_n", nFoto).putInt("sfondo_idx", -1).apply();
            Programma.sfondo(MainActivity.this);
        }
    }
}
