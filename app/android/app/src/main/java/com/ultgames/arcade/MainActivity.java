package com.ultgames.arcade;

import android.content.Intent;
import android.content.pm.PackageInfo;
import android.graphics.Rect;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.View;
import android.webkit.JavascriptInterface;
import androidx.core.content.FileProvider;
import com.getcapacitor.BridgeActivity;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    // A game turns this on (AndroidVolumeKeys.setActive(true)) when it wants the volume buttons as controls.
    // Only Up does that while you're playing with the phone sideways. Everywhere else they change the volume as usual.
    private volatile boolean volumeKeys = false;

    // Only Up turns this on (AndroidVolumeKeys.setEdgeLock(true)) while you're climbing: the bottom of the left and
    // right screen edges then stop starting Android's back swipe, which used to grab a thumb on the touch buttons.
    private volatile boolean edgeLock = false;

    public class VolumeKeys {
        @JavascriptInterface
        public void setActive(boolean on) { volumeKeys = on; }

        @JavascriptInterface
        public void setEdgeLock(boolean on) { runOnUiThread(() -> { edgeLock = on; applyEdgeLock(); }); }
    }

    // ---------- updates (updater.js) ----------
    // updater.js finds a newer release on GitHub; install() downloads its APK into the app's cache, checks that it
    // really is ULT Arcade, and opens Android's installer (the player taps Install; Android always asks). Only files
    // from this project's GitHub Releases are downloaded. Progress goes back to the page as 'ult-update' events.
    private static final String RELEASES = "https://github.com/zixiao-14is/ult-arcade/releases/download/";
    private volatile boolean downloading = false;
    private File updateFile() { return new File(new File(getCacheDir(), "updates"), "ULT-Arcade.apk"); }

    public class AppUpdate {
        @JavascriptInterface
        public String version() {
            try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionName; } catch (Exception e) { return "0"; }
        }

        @JavascriptInterface
        public void install(String url) {
            if (url == null || !url.startsWith(RELEASES) || !url.endsWith(".apk")) { report("error", 0, "That isn't a ULT Arcade release."); return; }
            if (downloading) return;
            downloading = true;
            new Thread(() -> { try { download(url); } finally { downloading = false; } }).start();
        }

        @JavascriptInterface
        public void openInstaller() { runOnUiThread(MainActivity.this::openInstallerNow); }
    }

    private void download(String address) {
        File out = updateFile(), part = new File(out.getPath() + ".part");
        try {
            out.getParentFile().mkdirs();
            HttpURLConnection c = (HttpURLConnection) new URL(address).openConnection();
            c.setInstanceFollowRedirects(true);   // GitHub sends the file from its download server
            c.setConnectTimeout(15000);
            c.setReadTimeout(30000);
            if (c.getResponseCode() != 200) throw new Exception("The server said " + c.getResponseCode() + ".");
            long total = c.getContentLengthLong(), got = 0;
            int lastPct = -1;
            try (InputStream in = c.getInputStream(); OutputStream os = new FileOutputStream(part)) {
                byte[] buf = new byte[64 * 1024];
                for (int n; (n = in.read(buf)) > 0; ) {
                    os.write(buf, 0, n);
                    got += n;
                    int pct = total > 0 ? (int) (got * 100 / total) : 0;
                    if (pct != lastPct) { lastPct = pct; report("progress", pct, null); }
                }
            }
            // only an APK of this very app: same package, and newer than the one running
            PackageInfo info = getPackageManager().getPackageArchiveInfo(part.getPath(), 0);
            PackageInfo self = getPackageManager().getPackageInfo(getPackageName(), 0);
            if (info == null || !getPackageName().equals(info.packageName)) throw new Exception("The download isn't ULT Arcade.");
            if (versionCode(info) <= versionCode(self)) throw new Exception("You already have this version.");
            if (out.exists()) out.delete();
            if (!part.renameTo(out)) throw new Exception("Could not save the download.");
            report("ready", 100, null);
            runOnUiThread(this::openInstallerNow);
        } catch (Exception e) {
            part.delete();
            report("error", 0, e.getMessage() != null && e.getMessage().endsWith(".") ? e.getMessage() : "The download failed. Check the connection and try again.");
        }
    }

    @SuppressWarnings("deprecation")
    private static long versionCode(PackageInfo p) { return Build.VERSION.SDK_INT >= 28 ? p.getLongVersionCode() : p.versionCode; }

    private void openInstallerNow() {
        File f = updateFile();
        if (!f.exists()) { report("error", 0, "Download it again."); return; }
        Uri uri = FileProvider.getUriForFile(this, getPackageName() + ".fileprovider", f);
        Intent i = new Intent(Intent.ACTION_VIEW);
        i.setDataAndType(uri, "application/vnd.android.package-archive");
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        try { startActivity(i); } catch (Exception e) { report("error", 0, "This phone has no app installer."); }
    }

    // tells updater.js (in the arcade page) how it's going
    private void report(String state, int pct, String message) {
        try {
            JSONObject d = new JSONObject().put("state", state).put("pct", pct);
            if (message != null) d.put("message", message);
            String js = "window.dispatchEvent(new CustomEvent('ult-update',{detail:" + d + "}))";
            runOnUiThread(() -> getBridge().getWebView().evaluateJavascript(js, null));
        } catch (Exception ignored) {}
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        View web = getBridge().getWebView();
        // WebView puts these objects in every page and frame it loads from now on, including the game's iframe
        getBridge().getWebView().addJavascriptInterface(new VolumeKeys(), "AndroidVolumeKeys");
        getBridge().getWebView().addJavascriptInterface(new AppUpdate(), "AndroidUpdate");
        updateFile().delete();   // an update that was installed (or given up on) isn't needed any more
        // the areas depend on the screen size, so place them again when the phone turns
        web.addOnLayoutChangeListener((v, l, t, r, b, ol, ot, or, ob) -> applyEdgeLock());
    }

    private void applyEdgeLock() {
        if (Build.VERSION.SDK_INT < 29) return;   // Android 9 and older have no back swipe
        View web = getBridge().getWebView();
        List<Rect> rects = new ArrayList<>();
        if (edgeLock) {
            float dp = getResources().getDisplayMetrics().density;
            int w = web.getWidth(), h = web.getHeight();
            int edge = Math.round(48 * dp);                  // wider than the back swipe's starting strip
            int tall = Math.min(h, Math.round(200 * dp));    // Android allows at most 200 dp per edge
            rects.add(new Rect(0, h - tall, edge, h));
            rects.add(new Rect(w - edge, h - tall, w, h));
        }
        web.setSystemGestureExclusionRects(rects);
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent e) {
        int code = e.getKeyCode();
        if (volumeKeys && (code == KeyEvent.KEYCODE_VOLUME_UP || code == KeyEvent.KEYCODE_VOLUME_DOWN)) {
            int action = e.getAction();
            // Android repeats key-down while a button is held; the game only needs the first press and the release
            boolean change = (action == KeyEvent.ACTION_DOWN && e.getRepeatCount() == 0) || action == KeyEvent.ACTION_UP;
            if (change) {
                String key = code == KeyEvent.KEYCODE_VOLUME_UP ? "up" : "down";
                boolean down = action == KeyEvent.ACTION_DOWN;
                // send it to the open game (the #game iframe of index.html), or to the page itself if there isn't one
                String js = "(function(){var f=document.getElementById('game');"
                    + "var w=(f&&f.style.display==='block'&&f.contentWindow)||window;"
                    + "w.dispatchEvent(new w.CustomEvent('volumekey',{detail:{key:'" + key + "',down:" + down + "}}));})()";
                getBridge().getWebView().evaluateJavascript(js, null);
            }
            return true;   // used by the game, so no volume change and no volume slider
        }
        return super.dispatchKeyEvent(e);
    }

    @Override
    public void onPause() {
        super.onPause();
        volumeKeys = false;   // the game pauses when the app goes to the background; it turns this back on when you resume
    }
}
