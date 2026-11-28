package de.schroeter.sparkorb;

import android.Manifest;
import android.app.Activity;
import android.app.DownloadManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.location.Location;
import android.location.LocationManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.speech.RecognizerIntent;
import android.view.ViewGroup;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONObject;

import java.util.ArrayList;

/** SparKorb: zeigt die Seite aus der App selbst (kein Server noetig) und hilft ihr mit Sprache, Standort, Navigation und Updates. */
public class MainActivity extends Activity {

    static final int SPRACHE = 55, STANDORT = 2;
    WebView web;
    private final Handler h = new Handler(Looper.getMainLooper());
    private boolean standortGeliefert;
    private long downloadId = -1;
    private BroadcastReceiver downloadFertig;

    @Override
    protected void onCreate(Bundle s) {
        super.onCreate(s);
        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#0f1412"));
        setContentView(web, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        WebSettings st = web.getSettings();
        st.setJavaScriptEnabled(true);
        st.setDomStorageEnabled(true);
        st.setAllowFileAccess(true);
        st.setCacheMode(WebSettings.LOAD_NO_CACHE);
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if ("file".equals(u.getScheme())) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Throwable ignored) { }
                return true;
            }
        });
        web.addJavascriptInterface(new Bruecke(this), "SK");
        web.loadUrl("file:///android_asset/web/index.html");
    }

    void js(final String code) { h.post(() -> { try { web.evaluateJavascript(code, null); } catch (Throwable ignored) { } }); }

    // ---------- Sprache (Google-Spracheingabe des Handys) ----------
    void spracheStarten() {
        h.post(() -> {
            try {
                Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                        .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                        .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "de-DE")
                        .putExtra(RecognizerIntent.EXTRA_PROMPT, "Was soll auf die Liste?");
                startActivityForResult(i, SPRACHE);
            } catch (Throwable t) {
                js("window.skSprache&&window.skSprache(null,'Spracheingabe fehlt auf dem Handy')");
            }
        });
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        if (req == SPRACHE) {
            String text = null;
            if (res == RESULT_OK && data != null) {
                ArrayList<String> l = data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
                if (l != null && !l.isEmpty()) text = l.get(0);
            }
            js("window.skSprache&&window.skSprache(" + (text == null ? "null" : JSONObject.quote(text)) + ")");
            return;
        }
        super.onActivityResult(req, res, data);
    }

    // ---------- Standort ----------
    void standortHolen() {
        h.post(() -> {
            if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED
                    && checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
                requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}, STANDORT);
                return;
            }
            standortGeliefert = false;
            Location best = null;
            try {
                LocationManager lm = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
                for (String p : lm.getProviders(true)) {
                    Location l = lm.getLastKnownLocation(p);
                    if (l != null && (best == null || l.getTime() > best.getTime())) best = l;
                }
                final Location alt = best;
                if (best != null && System.currentTimeMillis() - best.getTime() < 10 * 60 * 1000) { standortLiefern(best); return; }
                String prov = lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER) ? LocationManager.NETWORK_PROVIDER
                        : lm.isProviderEnabled(LocationManager.GPS_PROVIDER) ? LocationManager.GPS_PROVIDER : null;
                if (prov == null) { if (alt != null) standortLiefern(alt); else standortFehler("Standort ist am Handy ausgeschaltet"); return; }
                if (Build.VERSION.SDK_INT >= 30) {
                    lm.getCurrentLocation(prov, null, getMainExecutor(), l -> { if (l != null) standortLiefern(l); else if (alt != null) standortLiefern(alt); else standortFehler("Standort nicht gefunden"); });
                } else {
                    lm.requestSingleUpdate(prov, new android.location.LocationListener() {
                        public void onLocationChanged(Location l) { standortLiefern(l); }
                        public void onStatusChanged(String a, int b, Bundle c) { }
                        public void onProviderEnabled(String a) { }
                        public void onProviderDisabled(String a) { }
                    }, Looper.getMainLooper());
                }
                h.postDelayed(() -> { if (!standortGeliefert) { if (alt != null) standortLiefern(alt); else standortFehler("Standort nicht gefunden"); } }, 15000);
            } catch (SecurityException e) {
                standortFehler("Standort nicht erlaubt");
            } catch (Throwable t) {
                if (best != null) standortLiefern(best); else standortFehler("Standort nicht gefunden");
            }
        });
    }

    private void standortLiefern(Location l) {
        if (standortGeliefert) return;
        standortGeliefert = true;
        js("window.skStandort&&window.skStandort({lat:" + l.getLatitude() + ",lon:" + l.getLongitude() + "})");
    }

    private void standortFehler(String grund) {
        if (standortGeliefert) return;
        standortGeliefert = true;
        js("window.skStandort&&window.skStandort(null," + JSONObject.quote(grund) + ")");
    }

    @Override
    public void onRequestPermissionsResult(int req, String[] perms, int[] res) {
        if (req == STANDORT) {
            boolean ok = false;
            for (int r : res) if (r == PackageManager.PERMISSION_GRANTED) ok = true;
            if (ok) standortHolen(); else { standortGeliefert = false; standortFehler("Standort nicht erlaubt"); }
        }
    }

    // ---------- Update: neue APK laden und installieren ----------
    void updateLaden(final String url) {
        h.post(() -> {
            try {
                if (Build.VERSION.SDK_INT >= 26 && !getPackageManager().canRequestPackageInstalls()) {
                    startActivity(new Intent(android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName())));
                    js("window.skUpdateStand&&window.skUpdateStand('erlauben')");
                    return;
                }
                final DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
                DownloadManager.Request r = new DownloadManager.Request(Uri.parse(url))
                        .setTitle("SparKorb Update")
                        .setMimeType("application/vnd.android.package-archive")
                        .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE)
                        .setDestinationInExternalFilesDir(this, Environment.DIRECTORY_DOWNLOADS, "SparKorb-" + System.currentTimeMillis() + ".apk");
                if (downloadFertig != null) { try { unregisterReceiver(downloadFertig); } catch (Throwable ignored) { } }
                downloadFertig = new BroadcastReceiver() {
                    @Override
                    public void onReceive(Context c, Intent in) {
                        long id = in.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1);
                        if (id != downloadId) return;
                        try { unregisterReceiver(this); } catch (Throwable ignored) { }
                        downloadFertig = null;
                        Uri u = dm.getUriForDownloadedFile(id);
                        if (u == null) { js("window.skUpdateStand&&window.skUpdateStand('fehler')"); return; }
                        try {
                            startActivity(new Intent(Intent.ACTION_VIEW).setDataAndType(u, "application/vnd.android.package-archive")
                                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK));
                            js("window.skUpdateStand&&window.skUpdateStand('installieren')");
                        } catch (Throwable t) { js("window.skUpdateStand&&window.skUpdateStand('fehler')"); }
                    }
                };
                IntentFilter f = new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE);
                if (Build.VERSION.SDK_INT >= 33) registerReceiver(downloadFertig, f, Context.RECEIVER_EXPORTED);
                else registerReceiver(downloadFertig, f);
                downloadId = dm.enqueue(r);
                js("window.skUpdateStand&&window.skUpdateStand('laedt')");
            } catch (Throwable t) {
                oeffnen(url); // Notfall: im Browser laden
            }
        });
    }

    // ---------- Internet und Texterkennung (laufen im Hintergrund, Antwort per window.skAntwort) ----------
    static final String UA = "Mozilla/5.0 (Linux; Android 14; SM-S931B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36";
    private final java.util.concurrent.ExecutorService netz = java.util.concurrent.Executors.newFixedThreadPool(3);
    private final java.util.concurrent.ExecutorService leser = java.util.concurrent.Executors.newSingleThreadExecutor();
    private com.google.mlkit.vision.text.TextRecognizer erkenner;

    private java.net.HttpURLConnection verbinden(String url) throws Exception {
        java.net.HttpURLConnection c = (java.net.HttpURLConnection) new java.net.URL(url).openConnection();
        c.setConnectTimeout(15000); c.setReadTimeout(30000);
        c.setInstanceFollowRedirects(true);
        c.setRequestProperty("User-Agent", UA);
        c.setRequestProperty("Accept-Language", "de-DE,de;q=0.9");
        return c;
    }

    // ---------- Prospektbilder auf dem Handy merken (fuer Ausschnitte, auch wenn der Server zickt) ----------
    private boolean bilderAufgeraeumt = false;
    private java.io.File bildDatei(String url) {
        java.io.File d = new java.io.File(getCacheDir(), "bilder");
        if (!d.exists()) d.mkdirs();
        if (!bilderAufgeraeumt) { // aelter als 10 Tage: weg
            bilderAufgeraeumt = true;
            java.io.File[] alle = d.listFiles();
            if (alle != null) for (java.io.File x : alle) if (System.currentTimeMillis() - x.lastModified() > 10L * 24 * 3600 * 1000) x.delete();
        }
        return new java.io.File(d, Integer.toHexString(url.hashCode()) + "_" + url.length() + ".img");
    }
    private void speichernVon(String url, java.io.File f) throws Exception {
        Exception letzter = null;
        for (int versuch = 0; versuch < 3; versuch++) {
            try {
                java.net.HttpURLConnection c = verbinden(url);
                int code = c.getResponseCode();
                if (code != 200) throw new Exception("Bild: Server " + code);
                java.io.File tmp = new java.io.File(f.getPath() + ".tmp");
                try (java.io.InputStream in = c.getInputStream(); java.io.FileOutputStream out = new java.io.FileOutputStream(tmp)) {
                    byte[] b = new byte[16384]; int n;
                    while ((n = in.read(b)) > 0) out.write(b, 0, n);
                }
                if (!tmp.renameTo(f)) throw new Exception("Bild nicht gespeichert");
                return;
            } catch (Exception e) { letzter = e; try { Thread.sleep(800L * (versuch + 1)); } catch (InterruptedException ignored) { } }
        }
        throw letzter;
    }
    /** Bild aufs Handy holen. Antwort: {ok, pfad: "file:///..."} */
    void bild(final String id, final String url) {
        netz.execute(() -> {
            try {
                java.io.File f = bildDatei(url);
                if (!f.exists()) speichernVon(url, f);
                antwort(id, new JSONObject().put("ok", true).put("pfad", android.net.Uri.fromFile(f).toString()).toString());
            } catch (Throwable t) {
                try { antwort(id, new JSONObject().put("ok", false).put("fehler", String.valueOf(t.getMessage())).toString()); } catch (Throwable ignored) { }
            }
        });
    }

    private void antwort(String id, String json) { js("window.skAntwort&&window.skAntwort(" + JSONObject.quote(id) + "," + json + ")"); }

    /** Holt eine Seite als Text. Antwort: {ok, text} oder {ok:false, fehler} */
    void holen(final String id, final String url) {
        netz.execute(() -> {
            try {
                java.net.HttpURLConnection c = verbinden(url);
                int code = c.getResponseCode();
                if (code >= 400) { antwort(id, new JSONObject().put("ok", false).put("fehler", "Seite antwortet " + code).toString()); return; }
                java.io.InputStream in = c.getInputStream();
                java.io.ByteArrayOutputStream b = new java.io.ByteArrayOutputStream();
                byte[] buf = new byte[16384]; int n;
                while ((n = in.read(buf)) > 0) b.write(buf, 0, n);
                in.close();
                antwort(id, new JSONObject().put("ok", true).put("text", b.toString("UTF-8")).toString());
            } catch (Throwable t) {
                try { antwort(id, new JSONObject().put("ok", false).put("fehler", String.valueOf(t.getMessage())).toString()); } catch (Throwable ignored) { }
            }
        });
    }

    /** Liest eine Prospektseite mit der Texterkennung. Antwort: {ok, w, h, z: [[text, x, y, breite, hoehe], ...]} */
    void lesen(final String id, final String url) {
        leser.execute(() -> {
            try {
                java.io.File f = bildDatei(url);
                if (!f.exists()) speichernVon(url, f);
                android.graphics.Bitmap bmp = android.graphics.BitmapFactory.decodeFile(f.getAbsolutePath());
                if (bmp == null) { f.delete(); throw new Exception("Bild nicht lesbar"); }
                if (erkenner == null) erkenner = com.google.mlkit.vision.text.TextRecognition.getClient(com.google.mlkit.vision.text.latin.TextRecognizerOptions.DEFAULT_OPTIONS);
                com.google.mlkit.vision.text.Text t = com.google.android.gms.tasks.Tasks.await(
                        erkenner.process(com.google.mlkit.vision.common.InputImage.fromBitmap(bmp, 0)), 40, java.util.concurrent.TimeUnit.SECONDS);
                org.json.JSONArray z = new org.json.JSONArray();
                for (com.google.mlkit.vision.text.Text.TextBlock bl : t.getTextBlocks()) {
                    for (com.google.mlkit.vision.text.Text.Line ln : bl.getLines()) {
                        android.graphics.Rect r = ln.getBoundingBox();
                        if (r == null) continue;
                        z.put(new org.json.JSONArray().put(ln.getText()).put(r.left).put(r.top).put(r.width()).put(r.height()));
                    }
                }
                JSONObject o = new JSONObject().put("ok", true).put("w", bmp.getWidth()).put("h", bmp.getHeight()).put("z", z);
                bmp.recycle();
                antwort(id, o.toString());
            } catch (Throwable t) {
                try { antwort(id, new JSONObject().put("ok", false).put("fehler", String.valueOf(t.getMessage())).toString()); } catch (Throwable ignored) { }
            }
        });
    }

    void oeffnen(String url) {
        try { if (url != null && url.startsWith("https://")) startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); } catch (Throwable ignored) { }
    }

    @Override
    protected void onDestroy() {
        if (downloadFertig != null) { try { unregisterReceiver(downloadFertig); } catch (Throwable ignored) { } }
        super.onDestroy();
    }

    @Override
    public void onBackPressed() {
        js("window.skZurueck?window.skZurueck():0");
    }

    void beenden() { h.post(() -> moveTaskToBack(true)); }
}
