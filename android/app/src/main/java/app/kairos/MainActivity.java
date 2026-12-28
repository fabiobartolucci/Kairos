package app.kairos;

import android.Manifest;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.provider.MediaStore;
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
    static final int REQ_FILE = 11, REQ_MIC = 12, REQ_CAM = 13;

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
        if (code == REQ_MIC && micReq != null) {
            if (res.length > 0 && res[0] == PackageManager.PERMISSION_GRANTED)
                micReq.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
            else micReq.deny();
            micReq = null;
        }
    }

    @Override
    protected void onActivityResult(int code, int res, Intent data) {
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

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack(); else super.onBackPressed();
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
        public String versione() { return "1.1"; }
    }
}
