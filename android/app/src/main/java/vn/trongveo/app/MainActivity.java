package vn.trongveo.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.*;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.*;
import android.webkit.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.json.*;

public class MainActivity extends Activity {
    static MainActivity toi; WebView web; private String dangCho; boolean sanSang;

    @SuppressLint({"SetJavaScriptEnabled", "JavascriptInterface"})
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b); toi = this; Cau.khoiDong(this);
        if ((getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0) WebView.setWebContentsDebuggingEnabled(true);
        web = new WebView(this); web.setBackgroundColor(0xff17100e); setContentView(web);
        WebSettings s = web.getSettings(); s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setAllowFileAccess(false); s.setAllowContentAccess(false); s.setMediaPlaybackRequiresUserGesture(false);
        web.addJavascriptInterface(new Cau.Js(), "TV_ANDROID"); web.setOverScrollMode(WebView.OVER_SCROLL_NEVER);
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) { return tra(r.getUrl()); }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return r.isForMainFrame(); }
            @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { sanSang = false; recreate(); return true; }
        });
        nhan(getIntent()); web.loadUrl("https://app.trongveo.invalid/index.html"); xinQuyen();
    }
    void xinQuyen() {
        List<String> q = new ArrayList<>();
        if (Build.VERSION.SDK_INT >= 33) { q.add(Manifest.permission.READ_MEDIA_AUDIO); q.add(Manifest.permission.POST_NOTIFICATIONS); } else { q.add(Manifest.permission.READ_EXTERNAL_STORAGE); if (Build.VERSION.SDK_INT <= 29) q.add(Manifest.permission.WRITE_EXTERNAL_STORAGE); }
        q.removeIf(x -> checkSelfPermission(x) == PackageManager.PERMISSION_GRANTED); if (!q.isEmpty()) requestPermissions(q.toArray(new String[0]), 1);
    }
    @Override public void onRequestPermissionsResult(int c, String[] p, int[] g) { Cau.phat("quyen", new JSONObject()); }

    private static final Map<String, String> MIME = Map.of("html", "text/html", "js", "text/javascript", "css", "text/css", "woff2", "font/woff2", "png", "image/png", "json", "application/json");
    private WebResourceResponse tra(Uri u) {
        String h = u.getHost(); if (h == null || !h.endsWith(".trongveo.invalid")) return null; String p = u.getPath() == null ? "" : u.getPath().substring(1);
        try {
            InputStream in; String type;
            switch (h.split("\\.")[0]) {
                case "app": case "ext": if (p.contains("..")) return loi(403); in = getAssets().open("ui/" + p); type = MIME.getOrDefault(p.substring(p.lastIndexOf('.') + 1), "application/octet-stream"); break;
                case "cover": byte[] a = Kho.bia(this, p); if (a == null) return loi(404); in = new ByteArrayInputStream(a); type = "image/jpeg"; break;
                case "tg": String[] t = p.split("/"); String b = Cau.hoi("tgImage", new JSONObject().put("chat", t[0]).put("msg", Integer.parseInt(t[1])), 40); if (b == null || b.isEmpty()) return loi(404); in = new ByteArrayInputStream(android.util.Base64.decode(b, 0)); type = "image/jpeg"; break;
                default: return loi(404);
            }
            Map<String, String> H = new HashMap<>(); H.put("access-control-allow-origin", "*"); if (!h.startsWith("app") && !h.startsWith("ext")) H.put("cache-control", "max-age=86400");
            return new WebResourceResponse(type, type.startsWith("text") ? "utf-8" : null, 200, "OK", H, in);
        } catch (Exception e) { return loi(404); }
    }
    private WebResourceResponse loi(int c) { return new WebResourceResponse("text/plain", "utf-8", c, "Loi", new HashMap<>(), new ByteArrayInputStream(new byte[0])); }

    private void nhan(Intent i) { if (i != null && Intent.ACTION_SEND.equals(i.getAction())) { dangCho = i.getStringExtra(Intent.EXTRA_TEXT); i.setAction(null); if (sanSang) chiaSe(); } }
    void sanSang() { sanSang = true; chiaSe(); }
    private void chiaSe() { if (dangCho != null) try { Cau.phat("chia-se", new JSONObject().put("text", dangCho)); dangCho = null; } catch (JSONException ignored) { } }
    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); nhan(i); }
    @SuppressWarnings("deprecation") @Override public void onBackPressed() { web.evaluateJavascript("window.__tv&&__tv.back()", r -> { if (!"true".equals(r)) moveTaskToBack(true); }); }

    static final Map<Integer, java.util.concurrent.CompletableFuture<Intent>> CHO = new HashMap<>(); private static int ma = 100;
    Intent goi(Intent i) throws Exception { var f = new java.util.concurrent.CompletableFuture<Intent>(); int m = ++ma; CHO.put(m, f); runOnUiThread(() -> startActivityForResult(i, m)); return f.get(); }
    Intent goiSender(IntentSender s) throws Exception { var f = new java.util.concurrent.CompletableFuture<Intent>(); int m = ++ma; CHO.put(m, f); runOnUiThread(() -> { try { startIntentSenderForResult(s, m, null, 0, 0, 0); } catch (Exception e) { f.complete(null); } }); return f.get(); }
    @Override protected void onActivityResult(int c, int r, Intent d) { var f = CHO.remove(c); if (f != null) f.complete(r == RESULT_OK ? (d == null ? new Intent() : d) : null); }
    @Override protected void onDestroy() { sanSang = false; if (toi == this) toi = null; super.onDestroy(); NhacService.matUi(); }
}
