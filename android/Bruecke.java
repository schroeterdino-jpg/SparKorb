package de.schroeter.sparkorb;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.webkit.JavascriptInterface;

import org.json.JSONArray;
import org.json.JSONObject;

/** Verbindung zwischen Seite (JavaScript "SK") und Handy. */
public class Bruecke {
    private final MainActivity a;

    Bruecke(MainActivity a) { this.a = a; }

    private SharedPreferences p() { return a.getSharedPreferences("sparkorb", Context.MODE_PRIVATE); }

    /** Daten dauerhaft speichern (Liste, Einstellungen) */
    @JavascriptInterface
    public void speichern(String schluessel, String wert) { p().edit().putString(schluessel, wert).apply(); }

    @JavascriptInterface
    public String laden(String schluessel) { return p().getString(schluessel, ""); }

    @JavascriptInterface
    public void sprechen() { a.spracheStarten(); }

    @JavascriptInterface
    public void standort() { a.standortHolen(); }

    /** Navigation mit Google Maps. json: {lat, lon, name} fuer ein Ziel oder {ziele: [{lat, lon}, ...]} fuer eine Route ueber mehrere Laeden */
    @JavascriptInterface
    public String navigation(String json) {
        try {
            JSONObject o = new JSONObject(json);
            Intent i;
            if (o.has("ziele")) {
                JSONArray z = o.getJSONArray("ziele");
                if (z.length() == 0) return "fehler: kein Ziel";
                JSONObject last = z.getJSONObject(z.length() - 1);
                StringBuilder wp = new StringBuilder();
                for (int k = 0; k < z.length() - 1; k++) {
                    JSONObject e = z.getJSONObject(k);
                    if (wp.length() > 0) wp.append("|");
                    wp.append(e.getDouble("lat")).append(",").append(e.getDouble("lon"));
                }
                String url = "https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=" + last.getDouble("lat") + "," + last.getDouble("lon")
                        + (wp.length() > 0 ? "&waypoints=" + Uri.encode(wp.toString()) : "");
                i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            } else {
                i = new Intent(Intent.ACTION_VIEW, Uri.parse("google.navigation:q=" + o.getDouble("lat") + "," + o.getDouble("lon") + "&mode=d"));
            }
            i.setPackage("com.google.android.apps.maps");
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            if (i.resolveActivity(a.getPackageManager()) == null) {
                i.setPackage(null); // ohne Google Maps: irgendeine Karten-App oder der Browser
                if (!o.has("ziele")) i.setData(Uri.parse("geo:" + o.getDouble("lat") + "," + o.getDouble("lon") + "?q=" + o.getDouble("lat") + "," + o.getDouble("lon") + "(" + Uri.encode(o.optString("name", "Markt")) + ")"));
            }
            final Intent fi = i;
            a.runOnUiThread(() -> { try { a.startActivity(fi); } catch (Throwable ignored) { } });
            return "ok";
        } catch (Throwable t) { return "fehler: " + t.getMessage(); }
    }

    /** Bau-Nummer dieser App (fuer die Update-Meldung) */
    @JavascriptInterface
    public int version() {
        try { return a.getPackageManager().getPackageInfo(a.getPackageName(), 0).versionCode; } catch (Throwable t) { return 0; }
    }

    @JavascriptInterface
    public void updateLaden(String url) { a.updateLaden(url); }

    @JavascriptInterface
    public void oeffnen(String url) { a.oeffnen(url); }

    @JavascriptInterface
    public void beenden() { a.beenden(); }

    /** Seite aus dem Internet holen (Prospekte). Antwort kommt per window.skAntwort(id, {...}) */
    @JavascriptInterface
    public void holen(String id, String url) { if (url != null && url.startsWith("https://")) a.holen(id, url); }

    /** Prospektseite mit der Texterkennung lesen. Antwort per window.skAntwort(id, {...}) */
    @JavascriptInterface
    public void lesen(String id, String url) { if (url != null && url.startsWith("https://")) a.lesen(id, url); }

    /** Prospektbild aufs Handy holen und den Pfad zurueckgeben. Antwort per window.skAntwort(id, {...}) */
    @JavascriptInterface
    public void bild(String id, String url) { if (url != null && url.startsWith("https://")) a.bild(id, url); }
}
