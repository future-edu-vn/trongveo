package vn.trongveo.app;

import android.content.*;
import android.net.Uri;
import android.os.*;
import android.security.keystore.*;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.*;
import java.util.concurrent.*;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;
import okhttp3.*;
import org.json.*;

/** Cầu nối giữa giao diện web và Android. JS gọi goi(id, lệnh, tham số); Android trả qua __tv.ret, báo sự kiện qua __tv.ev, hỏi ngược qua __tv.ask. */
final class Cau {
    static Context ctx; static final Handler UI = new Handler(Looper.getMainLooper()); static final ExecutorService VIEC = Executors.newCachedThreadPool();
    static final OkHttpClient HTTP; static { Dispatcher d = new Dispatcher(); d.setMaxRequests(128); d.setMaxRequestsPerHost(64); HTTP = new OkHttpClient.Builder().dispatcher(d).connectTimeout(20, TimeUnit.SECONDS).readTimeout(40, TimeUnit.SECONDS).protocols(List.of(Protocol.HTTP_1_1)).build(); }
    static final String UA = "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36";
    static void khoiDong(Context c) { ctx = c.getApplicationContext(); Tai.khoiDong(); }
    static void chay(String js) { UI.post(() -> { MainActivity a = MainActivity.toi; if (a != null && a.web != null) a.web.evaluateJavascript(js, null); }); }
    static void phat(String ten, Object d) { chay("window.__tv&&__tv.ev(" + JSONObject.quote(ten) + "," + (d instanceof String s ? JSONObject.quote(s) : d) + ")"); }

    private static final Map<Integer, CompletableFuture<String>> HOI = new ConcurrentHashMap<>(); private static final java.util.concurrent.atomic.AtomicInteger SO = new java.util.concurrent.atomic.AtomicInteger();
    /** Hỏi JS rồi chờ; không được gọi từ luồng giao diện. */
    static String hoi(String loai, JSONObject d, int giay) throws IOException {
        if (MainActivity.toi == null) throw new IOException("Mở Trong Veo trên điện thoại để nghe bài này."); int n = SO.incrementAndGet(); CompletableFuture<String> f = new CompletableFuture<>(); HOI.put(n, f); chay("__tv.ask(" + n + "," + JSONObject.quote(loai) + "," + d + ")");
        try { return f.get(giay, TimeUnit.SECONDS); } catch (TimeoutException e) { throw new IOException("Ứng dụng không trả lời kịp."); } catch (InterruptedException e) { Thread.currentThread().interrupt(); throw new InterruptedIOException(); } catch (ExecutionException e) { throw new IOException(e.getCause().getMessage()); } finally { HOI.remove(n); }
    }
    static final class Js {
        @JavascriptInterface public void dap(int n, String v, String loi) { var f = HOI.get(n); if (f != null) { if (loi != null) f.completeExceptionally(new IOException(loi)); else f.complete(v); } }
        @JavascriptInterface public void goi(int id, String lenh, String thamSo) { VIEC.execute(() -> { try { Object v = xuLy(lenh, new JSONObject(thamSo)); chay("__tv.ret(" + id + ",true," + (v == null ? "null" : v instanceof String ? JSONObject.quote((String) v) : v) + ")"); } catch (Throwable e) { chay("__tv.ret(" + id + ",false," + JSONObject.quote(vi(e)) + ")"); } }); }
    }
    static String vi(Throwable e) { if (e instanceof UnknownHostException || e instanceof ConnectException || e instanceof SocketTimeoutException) return "Không kết nối được máy chủ. Hãy kiểm tra mạng."; return e.getMessage() == null ? e.toString() : e.getMessage(); }

    static Object xuLy(String l, JSONObject p) throws Exception {
        MainActivity a = MainActivity.toi;
        switch (l) {
            case "sanSang": UI.post(() -> { if (a != null) a.sanSang(); }); return null;
            case "phienBan": return ctx.getPackageManager().getPackageInfo(ctx.getPackageName(), 0).versionName;
            case "doc": { File f = tep(p.getString("k")); return f.exists() ? new String(Kho.docHet(f), StandardCharsets.UTF_8) : null; }
            case "ghi": { File f = tep(p.getString("k")), t = new File(f + ".tam"); try (FileOutputStream o = new FileOutputStream(t)) { o.write(p.getString("v").getBytes(StandardCharsets.UTF_8)); } if (!t.renameTo(f)) throw new IOException("Không ghi được dữ liệu."); return null; }
            case "docKin": { File f = tep("bi-mat"); return f.exists() ? moKhoa(Kho.docHet(f)) : null; }
            case "ghiKin": try (FileOutputStream o = new FileOutputStream(tep("bi-mat"))) { o.write(khoa(p.getString("v"))); } return null;
            case "quet": return Kho.quet(ctx);
            case "xoa": return Kho.xoa(a, p.getJSONArray("paths"));
            case "loi": return Kho.loi(ctx, p.getString("path"));
            case "ghiLoi": Kho.ghiLoi(ctx, p.getString("path"), p.getString("text")); return null;
            case "coBia": return Kho.bia(ctx, p.getString("id")) != null;
            case "ghiBia": Kho.ghiBia(ctx, p.getString("id"), p.optString("b", null)); return null;
            case "http": return http(p);
            case "mo": { Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(p.getString("url"))); i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); ctx.startActivity(i); return null; }
            case "chonTep": { Intent i = a.goi(new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*").addCategory(Intent.CATEGORY_OPENABLE)); if (i == null || i.getData() == null) return null; try (InputStream in = ctx.getContentResolver().openInputStream(i.getData())) { return new String(Kho.docHet(in, 1 << 20), StandardCharsets.UTF_8); } }
            case "vu": return NhacService.vu(p.optBoolean("pho"));
            case "xe": NhacService.xeMoi(); return null;
            case "sangMan": { boolean on = p.optBoolean("on"); UI.post(() -> { if (a != null) { if (on) a.getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); else a.getWindow().clearFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); } }); return null; }
            case "doTieng": return NhacService.doTieng();
            case "chanDoan": { String s = NhacService.chanDoan(); UI.post(() -> ((ClipboardManager) ctx.getSystemService(Context.CLIPBOARD_SERVICE)).setPrimaryClip(ClipData.newPlainText("Trong Veo", s))); return s; }
            case "xinQuyen": UI.post(() -> { if (a != null) a.xinQuyen(); }); return null;
            case "tai.ds": return Tai.ds(); case "tai.them": return Tai.them(p); case "tai.lenh": return Tai.lenh(p); case "tai.cai": Tai.cai(p); return null;
            case "phat": case "sapPhat": case "dung": case "tiep": case "tua": case "am": case "eq": case "trangThai": return NhacService.lenh(l, p);
            default: throw new IOException("Không có lệnh " + l);
        }
    }
    private static File tep(String k) throws IOException { if (!k.matches("[a-z0-9-]{1,60}")) throw new IOException("Tên dữ liệu sai."); return new File(ctx.getFilesDir(), k + ".json"); }

    static boolean trongMang(InetAddress i) { byte[] b = i.getAddress(); return i.isAnyLocalAddress() || i.isLoopbackAddress() || i.isLinkLocalAddress() || i.isSiteLocalAddress() || (b.length == 4 && (b[0] & 255) == 100 && (b[1] & 192) == 64) || (b.length == 16 && (b[0] & 0xfe) == 0xfc); }
    static boolean hopLe(JSONArray hosts, String h) { for (int i = 0; i < hosts.length(); i++) { String x = hosts.optString(i); if (x.startsWith("*.") ? h.equals(x.substring(2)) || h.endsWith(x.substring(1)) : h.equals(x)) return true; } return false; }
    /** hosts có giá trị khi extension gọi: chỉ https, đúng máy chủ đã khai, không vào mạng nội bộ, kể cả sau chuyển hướng. */
    private static JSONObject http(JSONObject p) throws Exception {
        String url = p.getString("url"); JSONArray hosts = p.optJSONArray("hosts"); JSONObject H = p.optJSONObject("headers"); String body = p.isNull("body") ? null : p.optString("body", null), m = p.optString("method", "GET");
        OkHttpClient c = hosts == null ? HTTP : HTTP.newBuilder().followRedirects(false).followSslRedirects(false).dns(h -> { List<InetAddress> l = Dns.SYSTEM.lookup(h); for (InetAddress i : l) if (trongMang(i)) throw new UnknownHostException("Extension không được truy cập mạng nội bộ."); return l; }).build();
        for (int k = 0; k < 6; k++) {
            HttpUrl u = HttpUrl.get(url); if (hosts != null && (!u.isHttps() || !hopLe(hosts, u.host()))) throw new IOException("Extension chưa khai báo máy chủ " + u.host() + ".");
            Request.Builder b = new Request.Builder().url(u).header("User-Agent", UA); if (H != null) for (Iterator<String> i = H.keys(); i.hasNext(); ) { String n = i.next(); b.header(n, H.getString(n)); }
            b.method(m, body != null ? RequestBody.create(body.getBytes(StandardCharsets.UTF_8)) : m.equals("POST") ? RequestBody.create(new byte[0]) : null);
            try (Response r = c.newCall(b.build()).execute()) {
                if (hosts != null && r.isRedirect() && r.header("Location") != null) { url = u.resolve(r.header("Location")).toString(); continue; }
                if (p.optBoolean("b64") && r.code() == 200 && H != null && !H.optString("range").isEmpty() && !r.header("Content-Type", "").startsWith("text/html")) { JSONObject h = new JSONObject(); for (String n : r.headers().names()) h.put(n.toLowerCase(Locale.ROOT), r.header(n)); return new JSONObject().put("status", 200).put("url", r.request().url().toString()).put("headers", h).put("body", ""); } // máy chủ không chịu trả từng đoạn: đừng kéo cả tệp
                JSONObject h = new JSONObject(); for (String n : r.headers().names()) h.put(n.toLowerCase(Locale.ROOT), r.header(n));
                return new JSONObject().put("status", r.code()).put("url", r.request().url().toString()).put("headers", h).put("body", p.optBoolean("b64") ? Base64.encodeToString(Kho.docHet(r.body().byteStream(), 8 << 20), Base64.NO_WRAP) : new String(Kho.docHet(r.body().byteStream(), 8 << 20), StandardCharsets.UTF_8));
            }
        } throw new IOException("Máy chủ chuyển hướng quá nhiều lần.");
    }
    private static SecretKey chia() throws Exception {
        KeyStore k = KeyStore.getInstance("AndroidKeyStore"); k.load(null); if (k.containsAlias("trongveo")) return (SecretKey) k.getKey("trongveo", null);
        KeyGenerator g = KeyGenerator.getInstance("AES", "AndroidKeyStore"); g.init(new KeyGenParameterSpec.Builder("trongveo", KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT).setBlockModes("GCM").setEncryptionPaddings("NoPadding").setKeySize(256).build()); return g.generateKey();
    }
    private static byte[] khoa(String s) throws Exception { Cipher c = Cipher.getInstance("AES/GCM/NoPadding"); c.init(Cipher.ENCRYPT_MODE, chia()); byte[] d = c.doFinal(s.getBytes(StandardCharsets.UTF_8)), o = new byte[12 + d.length]; System.arraycopy(c.getIV(), 0, o, 0, 12); System.arraycopy(d, 0, o, 12, d.length); return o; }
    private static String moKhoa(byte[] b) { try { Cipher c = Cipher.getInstance("AES/GCM/NoPadding"); c.init(Cipher.DECRYPT_MODE, chia(), new GCMParameterSpec(128, b, 0, 12)); return new String(c.doFinal(b, 12, b.length - 12), StandardCharsets.UTF_8); } catch (Exception e) { return null; } }
}
