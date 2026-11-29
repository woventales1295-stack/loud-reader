package com.devise.loudreader.app;

import android.app.job.JobParameters;
import android.app.job.JobService;
import android.os.Handler;
import android.os.Looper;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.util.List;

/** Runs every ~15 minutes on Wi-Fi: loads the app invisibly, lets it sync with paired devices, then closes it. */
public class SyncJob extends JobService {
    private WebView web;
    private JobParameters params;
    private final Handler h = new Handler(Looper.getMainLooper());

    @Override
    public boolean onStartJob(JobParameters p) {
        if (MainActivity.active) return false;   // the app is open and syncs by itself
        params = p;
        web = new WebView(getApplicationContext());
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        web.addJavascriptInterface(new BgBridge(), "AndroidBridge");
        web.setWebViewClient(new WebViewClient());
        web.loadUrl("file:///android_asset/index.html");
        h.postDelayed(new Runnable() { public void run() { finish(false); } }, 4 * 60 * 1000L);
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters p) {
        cleanup();
        return true;
    }

    private void finish(boolean again) {
        cleanup();
        if (params != null) { JobParameters p = params; params = null; jobFinished(p, again); }
    }

    private void cleanup() {
        h.removeCallbacksAndMessages(null);
        if (web != null) { try { web.stopLoading(); web.destroy(); } catch (Throwable ignored) { } web = null; }
    }

    /** The few calls the page makes in the background; everything that needs a screen does nothing. */
    private class BgBridge {
        @JavascriptInterface public boolean isBackground() { return true; }
        @JavascriptInterface public void bgDone() { h.post(new Runnable() { public void run() { finish(false); } }); }
        @JavascriptInterface public String localIps() {
            StringBuilder sb = new StringBuilder("[");
            List<String> ips = SyncServer.localIps();
            for (int i = 0; i < ips.size(); i++) { if (i > 0) sb.append(','); sb.append('"').append(ips.get(i)).append('"'); }
            return sb.append("]").toString();
        }
        @JavascriptInterface public void setBackgroundSync(boolean on) { }
        @JavascriptInterface public boolean beginSave(String filename, String mime) { return false; }
        @JavascriptInterface public boolean appendChunk(String base64Chunk) { return false; }
        @JavascriptInterface public String finishSave() { return ""; }
        @JavascriptInterface public void abortSave() { }
        @JavascriptInterface public void setOrientation(String mode) { }
        @JavascriptInterface public void setBrightness(float level) { }
        @JavascriptInterface public void setVolumeKeyPaging(boolean on) { }
        @JavascriptInterface public boolean copyText(String text) { return false; }
        @JavascriptInterface public boolean lookupWord(String word) { return false; }
        @JavascriptInterface public boolean openUri(String uri, String mime) { return false; }
        @JavascriptInterface public String syncStart() { return "{}"; }
        @JavascriptInterface public void syncStop() { }
        @JavascriptInterface public String syncBody(int id) { return ""; }
        @JavascriptInterface public void syncReply(int id, int status, String text) { }
        @JavascriptInterface public void setKeepScreenOn(boolean on) { }
        @JavascriptInterface public void pickFolder() { }
        @JavascriptInterface public String readImportChunk(String id, long offset, int length) { return ""; }
    }
}
