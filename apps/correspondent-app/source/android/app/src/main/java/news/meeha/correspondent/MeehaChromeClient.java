package news.meeha.correspondent;

import android.app.Activity;
import android.content.ContentResolver;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;
import android.util.Log;
import android.graphics.Bitmap;
import android.os.Message;
import android.view.View;
import android.webkit.ConsoleMessage;
import android.webkit.GeolocationPermissions;
import android.webkit.JsPromptResult;
import android.webkit.JsResult;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import android.widget.Toast;

import androidx.core.content.FileProvider;


import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * r40 (field report, 2026-12-12): a 16 MB clip picked from the gallery stayed at 0% with
 * "লাইন দুর্বল" on good Wi-Fi, the preview did not play and the quick copy failed with
 * "network error" — the web screen could not read the picked file at all.
 *
 * The gallery hands the app a content:// link that the web view reads lazily, again and
 * again, long after the pick (photo-picker links, cloud copies, files the phone converts
 * on the fly can all fail then). Here every picked file is first copied once, natively,
 * into the app's own cache, and the web screen gets that steady local copy instead.
 * Capacitor's own picker (camera, gallery, accept types) stays exactly as it was.
 * If a copy fails, the original link is passed on, as before.
 *
 * It WRAPS Capacitor's own chrome client and hands every call to it (a second
 * BridgeWebChromeClient crashed on the first-start permission request in the emulator).
 */
public class MeehaChromeClient extends WebChromeClient {

    private static final String TAG = "MeehaPick";
    private static final long KEEP_MS = 48L * 60 * 60 * 1000;
    private static final ExecutorService IO = Executors.newSingleThreadExecutor();

    private final Activity activity;
    private final WebChromeClient inner;

    public MeehaChromeClient(Activity activity, WebChromeClient inner) {
        this.activity = activity;
        this.inner = inner;
    }

    // ---- everything else goes to Capacitor's client unchanged ----
    @Override public void onShowCustomView(View view, CustomViewCallback callback) { inner.onShowCustomView(view, callback); }
    @Override public void onHideCustomView() { inner.onHideCustomView(); }
    @Override public void onPermissionRequest(PermissionRequest request) { inner.onPermissionRequest(request); }
    @Override public void onPermissionRequestCanceled(PermissionRequest request) { inner.onPermissionRequestCanceled(request); }
    @Override public boolean onJsAlert(WebView view, String url, String message, JsResult result) { return inner.onJsAlert(view, url, message, result); }
    @Override public boolean onJsConfirm(WebView view, String url, String message, JsResult result) { return inner.onJsConfirm(view, url, message, result); }
    @Override public boolean onJsPrompt(WebView view, String url, String message, String defaultValue, JsPromptResult result) { return inner.onJsPrompt(view, url, message, defaultValue, result); }
    @Override public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) { inner.onGeolocationPermissionsShowPrompt(origin, callback); }
    @Override public void onGeolocationPermissionsHidePrompt() { inner.onGeolocationPermissionsHidePrompt(); }
    @Override public boolean onConsoleMessage(ConsoleMessage consoleMessage) { return inner.onConsoleMessage(consoleMessage); }
    @Override public void onProgressChanged(WebView view, int newProgress) { inner.onProgressChanged(view, newProgress); }
    @Override public void onReceivedTitle(WebView view, String title) { inner.onReceivedTitle(view, title); }
    @Override public void onReceivedIcon(WebView view, Bitmap icon) { inner.onReceivedIcon(view, icon); }
    @Override public boolean onCreateWindow(WebView view, boolean isDialog, boolean isUserGesture, Message resultMsg) { return inner.onCreateWindow(view, isDialog, isUserGesture, resultMsg); }
    @Override public void onCloseWindow(WebView window) { inner.onCloseWindow(window); }
    @Override public Bitmap getDefaultVideoPoster() { return inner.getDefaultVideoPoster(); }
    @Override public View getVideoLoadingProgressView() { return inner.getVideoLoadingProgressView(); }

    @Override
    public boolean onShowFileChooser(WebView webView, final ValueCallback<Uri[]> filePathCallback, final FileChooserParams params) {
        return inner.onShowFileChooser(webView, picked -> {
            if (picked == null || picked.length == 0) {
                filePathCallback.onReceiveValue(picked);
                return;
            }
            boolean video = false;
            for (String t : params.getAcceptTypes()) if (t != null && t.startsWith("video")) video = true;
            if (video) {
                try {
                    Toast.makeText(activity, "ভিডিও প্রস্তুত হচ্ছে…", Toast.LENGTH_SHORT).show();
                } catch (Exception ignored) {
                    // no toast is fine
                }
            }
            IO.execute(() -> {
                cleanOld();
                Uri[] out = new Uri[picked.length];
                for (int i = 0; i < picked.length; i++) out[i] = copyOrKeep(picked[i], i);
                activity.runOnUiThread(() -> filePathCallback.onReceiveValue(out));
            });
        }, params);
    }

    private File baseDir() {
        return new File(activity.getCacheDir(), "picked");
    }

    private Uri copyOrKeep(Uri src, int index) {
        if (src == null) return null;
        String scheme = src.getScheme();
        String auth = src.getAuthority();
        // our own files (the photo the camera just wrote) are already steady
        if (!"content".equals(scheme) || (auth != null && auth.equals(activity.getPackageName() + ".fileprovider"))) return src;
        File dir = new File(baseDir(), System.currentTimeMillis() + "-" + index);
        File dst = null;
        try {
            if (!dir.mkdirs() && !dir.isDirectory()) return src;
            dst = new File(dir, safeName(displayName(src)));
            ContentResolver cr = activity.getContentResolver();
            long n = 0;
            try (InputStream in = cr.openInputStream(src); OutputStream os = new FileOutputStream(dst)) {
                if (in == null) throw new IllegalStateException("no stream");
                byte[] buf = new byte[1 << 20];
                int r;
                while ((r = in.read(buf)) > 0) {
                    os.write(buf, 0, r);
                    n += r;
                }
            }
            if (n <= 0) throw new IllegalStateException("empty copy");
            Log.i(TAG, "copied " + n + " bytes from " + src);
            return FileProvider.getUriForFile(activity, activity.getPackageName() + ".fileprovider", dst);
        } catch (Exception e) {
            Log.w(TAG, "copy failed, passing the original link on: " + e);
            if (dst != null) //noinspection ResultOfMethodCallIgnored
                dst.delete();
            //noinspection ResultOfMethodCallIgnored
            dir.delete();
            return src;
        }
    }

    private String displayName(Uri u) {
        try (Cursor c = activity.getContentResolver().query(u, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                String s = c.getString(0);
                if (s != null && !s.trim().isEmpty()) return s;
            }
        } catch (Exception ignored) {
            // fall through
        }
        String last = u.getLastPathSegment();
        return last != null ? last : "file";
    }

    private static String safeName(String name) {
        String s = name.replaceAll("[\\\\/:*?\"<>|\\u0000-\\u001f]", "_").trim();
        if (s.isEmpty()) s = "file";
        if (s.length() > 120) {
            int dot = s.lastIndexOf('.');
            String ext = dot > 0 && s.length() - dot <= 8 ? s.substring(dot) : "";
            s = s.substring(0, 120 - ext.length()) + ext;
        }
        return s;
    }

    /** Copies older than two days are no longer needed (the HD original is kept by the app itself). */
    private void cleanOld() {
        File[] dirs = baseDir().listFiles();
        if (dirs == null) return;
        long now = System.currentTimeMillis();
        for (File d : dirs) {
            if (now - d.lastModified() < KEEP_MS) continue;
            File[] fs = d.listFiles();
            if (fs != null) for (File f : fs) //noinspection ResultOfMethodCallIgnored
                f.delete();
            //noinspection ResultOfMethodCallIgnored
            d.delete();
        }
    }
}
