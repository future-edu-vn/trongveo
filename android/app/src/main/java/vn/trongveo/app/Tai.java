package vn.trongveo.app;

import android.util.Base64;
import java.io.*;
import java.net.*;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.*;
import java.util.regex.*;
import javax.crypto.Cipher;
import javax.crypto.spec.*;
import okhttp3.*;
import org.json.*;

/** Tải đa luồng, tạm dừng, tải tiếp, giải nén, nhập kho. Cùng cách làm với bản Windows. */
final class Tai {
    private static final Map<String, JSONObject> DS = new LinkedHashMap<>(); private static final Map<String, Luot> CHAY = new ConcurrentHashMap<>(); private static int luong = 8, song = 2; private static boolean tuGiai = true; private static List<String> matKhau = new ArrayList<>(); private static boolean xong;
    private static final class Luot { volatile boolean huy; final Set<Call> goi = ConcurrentHashMap.newKeySet(); final AtomicLong da = new AtomicLong(); void huy() { huy = true; for (Call c : goi) c.cancel(); } }
    private static File tep() { return new File(Cau.ctx.getFilesDir(), "tai-ve.json"); } private static File tam(String id) { File b = Cau.ctx.getExternalFilesDir("tam"); return new File(b == null ? new File(Cau.ctx.getFilesDir(), "tam") : b, id); }
    static synchronized void khoiDong() { if (xong) return; xong = true; try { JSONArray a = new JSONArray(new String(Kho.docHet(tep()), StandardCharsets.UTF_8)); for (int i = 0; i < a.length(); i++) { JSONObject j = a.getJSONObject(i); if (List.of("active", "extract").contains(j.optString("status"))) j.put("status", "paused"); DS.put(j.getString("id"), j); } } catch (Exception ignored) { } Cau.VIEC.execute(() -> { while (true) try { Thread.sleep(3000); luu(); } catch (InterruptedException e) { return; } }); }
    private static String cu = ""; private static void luu() { try { JSONArray a = new JSONArray(); synchronized (DS) { for (JSONObject j : DS.values()) synchronized (j) { a.put(new JSONObject(j.toString())); } } String s = a.toString(); if (s.equals(cu)) return; File t = new File(tep() + ".tam"); try (FileOutputStream o = new FileOutputStream(t)) { o.write(s.getBytes(StandardCharsets.UTF_8)); } if (t.renameTo(tep())) cu = s; } catch (Exception ignored) { } }
    private static JSONObject nhin(JSONObject j) { synchronized (j) { try { JSONObject o = new JSONObject(j.toString()); o.remove("file"); JSONArray s = (JSONArray) o.remove("segs"); return o.put("threads", s == null ? 0 : s.length()); } catch (JSONException e) { throw new RuntimeException(e); } } }
    private static void bao(JSONObject j) { Cau.phat("job", nhin(j)); }
    static JSONArray ds() { JSONArray a = new JSONArray(); synchronized (DS) { for (JSONObject j : DS.values()) a.put(nhin(j)); } return a; }
    static void cai(JSONObject p) { luong = Math.max(1, Math.min(32, p.optInt("threads", 8))); song = Math.max(1, Math.min(6, p.optInt("parallel", 2))); tuGiai = p.optBoolean("autoExtract", true); JSONArray a = p.optJSONArray("passwords"); List<String> l = new ArrayList<>(); if (a != null) for (int i = 0; i < a.length(); i++) l.add(a.optString(i)); matKhau = l; bom(); }
    static JSONArray them(JSONObject p) throws JSONException { JSONArray f = p.getJSONArray("files"), ids = new JSONArray(); for (int i = 0; i < f.length(); i++) { JSONObject x = f.getJSONObject(i); String id = UUID.randomUUID().toString(); JSONObject j = new JSONObject().put("id", id).put("file", x).put("name", x.isNull("name") ? JSONObject.NULL : sach(x.getString("name"))).put("size", x.optLong("size")).put("done", 0).put("speed", 0).put("status", "queued").put("added", System.currentTimeMillis()).put("sub", p.optString("sub")); if (p.has("bia")) j.put("bia", p.getString("bia")); synchronized (DS) { DS.put(id, j); } ids.put(id); bao(j); } bom(); return ids; }
    private static void dat(JSONObject j, String k, Object v) { synchronized (j) { try { j.put(k, v); } catch (JSONException ignored) { } } }
    static Object lenh(JSONObject p) throws Exception {
        String op = p.getString("op"), id = p.optString("id"); JSONObject j; synchronized (DS) { j = DS.get(id); }
        if (op.equals("clear")) { synchronized (DS) { DS.values().removeIf(x -> { boolean b = "done".equals(x.optString("status")) && !x.optBoolean("needPw"); if (b) Kho.xoaHet(tam(x.optString("id"))); return b; }); } return ds(); }
        if (j == null) return null;
        switch (op) {
            case "pause": dung(j); break; case "resume": if (List.of("paused", "error").contains(j.optString("status"))) { dat(j, "status", "queued"); dat(j, "error", JSONObject.NULL); bao(j); bom(); } break;
            case "remove": dung(j); synchronized (DS) { DS.remove(id); } Thread.sleep(200); Kho.xoaHet(tam(id)); Cau.phat("job-gone", id); break;
            case "unpack": return giai(j, p.optString("arg"));
        } return null;
    }
    private static void dung(JSONObject j) { if (List.of("active", "queued").contains(j.optString("status"))) { dat(j, "status", "paused"); dat(j, "speed", 0); } Luot l = CHAY.get(j.optString("id")); if (l != null) l.huy(); bao(j); }
    private static synchronized void bom() { while (CHAY.size() < song) { JSONObject n = null; synchronized (DS) { for (JSONObject j : DS.values()) if ("queued".equals(j.optString("status")) && !CHAY.containsKey(j.optString("id"))) { n = j; break; } } if (n == null) break; JSONObject j = n; Luot l = new Luot(); CHAY.put(j.optString("id"), l); dat(j, "status", "active"); Cau.VIEC.execute(() -> chay(j, l)); } thongBao(); }
    private static void thongBao() { int n = 0; long a = 0, b = 0; String t = ""; synchronized (DS) { for (JSONObject j : DS.values()) if (List.of("active", "queued", "extract").contains(j.optString("status"))) { n++; if (j.optString("status").equals("active")) { a += j.optLong("done"); b += j.optLong("size"); t = j.optString("name"); } } } TaiService.cap(n, b > 0 ? (int) (a * 100 / b) : -1, t); }

    private static void chay(JSONObject j, Luot l) {
        try { bao(j); File f = tai(j, l); if (l.huy) return; dat(j, "status", "extract"); dat(j, "speed", 0); bao(j); nhap(j, f, ""); }
        catch (Throwable e) { if (!l.huy) { dat(j, "status", "error"); dat(j, "speed", 0); String m = e.getMessage(); dat(j, "error", m != null && m.contains("ENOSPC") ? "Máy đã đầy bộ nhớ." : Cau.vi(e)); } }
        finally { CHAY.remove(j.optString("id")); bao(j); luu(); bom(); }
    }
    private static Request.Builder yc(String u, JSONObject f) { Request.Builder b = new Request.Builder().url(u).header("User-Agent", Cau.UA).header("Accept-Encoding", "identity"); JSONObject h = f.optJSONObject("headers"); if (h != null) for (Iterator<String> i = h.keys(); i.hasNext(); ) { String n = i.next(); b.header(n, h.optString(n)); } return b; }
    private static Response goi(Request r, Luot l) throws IOException { Call c = Cau.HTTP.newCall(r); l.goi.add(c); if (l.huy) c.cancel(); return c.execute(); }
    private static String link(JSONObject f) throws IOException { return f.has("mega") || f.has("page") ? Cau.hoi("freshUrl", f, 60) : f.optString("url"); }

    private static File tai(JSONObject j, Luot l) throws Exception {
        JSONObject f = j.getJSONObject("file"); boolean tg = f.has("tg"), mega = f.has("mega"); String[] url = {tg ? null : link(f)}; long size = f.optLong("size"); boolean ch = tg || mega; String ten = null, etag = "";
        if (!ch) try (Response r = goi(yc(url[0], f).header("Range", "bytes=0-0").build(), l)) {
            String ct = r.header("Content-Type", ""), cd = r.header("Content-Disposition"), h = r.request().url().host();
            if (ct.startsWith("text/html") && cd == null) { String b = new String(Kho.docHet(r.body().byteStream(), 4 << 20), StandardCharsets.UTF_8); if (h.contains("google")) throw new IOException(Pattern.compile("quota|too many users|vượt quá", 2).matcher(b).find() ? "Tệp Google Drive đã hết lượt tải trong ngày. Hãy thử lại sau 24 giờ." : "Google Drive không cho tải: tệp chưa được chia sẻ công khai hoặc đã bị gỡ."); throw new IOException("Link này mở ra một trang web, không phải tệp."); }
            if (!r.isSuccessful()) throw new IOException(r.code() == 404 ? "Link không còn tồn tại (404)." : "Máy chủ trả lỗi " + r.code() + "."); String cr = r.header("Content-Range"); if (r.code() == 206 && cr != null && cr.matches(".*/\\d+")) { size = Long.parseLong(cr.substring(cr.indexOf('/') + 1)); ch = true; } else size = Math.max(0, r.body().contentLength()); ten = tenTu(cd, r.request().url()); etag = r.header("ETag", ""); url[0] = r.request().url().toString();
        }
        if (j.isNull("name")) dat(j, "name", sach(ten)); File d = tam(j.getString("id")); d.mkdirs(); File ra = new File(d, "tep.dangtai"); JSONArray S = j.optJSONArray("segs");
        if (S != null && (!ra.exists() || !ch || size != j.optLong("size") || !etag.equals(j.optString("etag")))) S = null;
        if (S == null) { S = new JSONArray(); long n = ch && size > 0 ? Math.max(1, Math.min(tg ? 4 : mega ? Math.min(6, luong) : luong, (size + (1 << 20) - 1) >> 20)) : 1, buoc = tg ? (size / n / 524288 + 1) * 524288 : (size / n / 4096 + 1) * 4096; if (n == 1) S.put(doan(0, size > 0 ? size : -1)); else for (long a = 0; a < size; a += buoc) S.put(doan(a, Math.min(a + buoc, size))); if (d.getUsableSpace() < size + (50 << 20)) throw new IOException("Máy không đủ bộ nhớ để tải tệp này."); }
        synchronized (j) { j.put("segs", S).put("size", size).put("etag", etag); } long da = 0; for (int i = 0; i < S.length(); i++) da += S.getJSONObject(i).getLong("p") - S.getJSONObject(i).getLong("a"); l.da.set(da);
        AtomicReference<Exception> loi = new AtomicReference<>(); boolean chia = ch; CountDownLatch c = new CountDownLatch(S.length());
        try (RandomAccessFile r = new RandomAccessFile(ra, "rw")) {
            var kenh = r.getChannel(); for (int i = 0; i < S.length(); i++) { JSONObject s = S.getJSONObject(i); Cau.VIEC.execute(() -> { try { if (tg) tele(s, f, kenh, l); else mot(s, f, url, kenh, l, chia); } catch (Exception e) { if (!l.huy && loi.compareAndSet(null, e)) for (Call x : l.goi) x.cancel(); } finally { c.countDown(); } }); }
            long truoc = da, t = System.nanoTime(); while (!c.await(500, TimeUnit.MILLISECONDS)) { long nay = l.da.get(), t2 = System.nanoTime(); double v = (nay - truoc) * 1e9 / (t2 - t), v0 = j.optDouble("speed"); dat(j, "speed", Math.round(v0 > 0 ? v0 * .6 + v * .4 : v)); dat(j, "done", nay); truoc = nay; t = t2; if (!l.huy) { bao(j); thongBao(); } }
        }
        dat(j, "done", l.da.get()); if (l.huy) return null; if (loi.get() != null) throw loi.get(); if (size > 0 && ra.length() != size) { dat(j, "segs", null); throw new IOException("Tệp tải về thiếu dữ liệu, hãy tải lại."); }
        File x = new File(d, "x"); x.mkdirs(); File y = new File(x, j.getString("name")); if (!ra.renameTo(y)) throw new IOException("Không ghi được tệp."); synchronized (j) { j.remove("segs"); j.put("size", y.length()).put("done", y.length()).put("path", y.getPath()); } return y;
    }
    private static JSONObject doan(long a, long b) throws JSONException { return new JSONObject().put("a", a).put("b", b).put("p", a); }
    private static final class Ma extends IOException { final int c; Ma(int c) { super("Máy chủ trả lỗi " + c + "."); this.c = c; } }
    private static void mot(JSONObject s, JSONObject f, String[] url, java.nio.channels.FileChannel k, Luot l, boolean chia) throws Exception {
        JSONObject cr = f.optJSONObject("crypt"); long b = s.getLong("b"), p = s.getLong("p"); byte[] z = new byte[131072];
        for (int lan = 0; b < 0 || p < b; ) { long dau = p; try {
                long vt = cr != null ? p - p % 16 : p; Request.Builder q; if (cr != null) q = yc(url[0] + "/" + vt + "-" + (b - 1), f); else { q = yc(url[0], f); if (chia && b > 0) q.header("Range", "bytes=" + p + "-" + (b - 1)); else if (p > 0) { l.da.addAndGet(-p); p = vt = 0; } }
                try (Response r = goi(q.build(), l)) {
                    if (cr == null && chia && b > 0 ? r.code() != 206 : !r.isSuccessful()) throw new Ma(r.code()); Cipher g = null;
                    if (cr != null) { byte[] iv = new byte[16]; System.arraycopy(hex(cr.getString("nonce")), 0, iv, 0, 8); ByteBuffer.wrap(iv).putLong(8, vt / 16); g = Cipher.getInstance("AES/CTR/NoPadding"); g.init(Cipher.DECRYPT_MODE, new SecretKeySpec(hex(cr.getString("key")), "AES"), new IvParameterSpec(iv)); }
                    InputStream in = r.body().byteStream(); int bo = (int) (p - vt), n; while ((n = in.read(z)) > 0) { byte[] d = g == null ? z : g.update(z, 0, n); if (g != null && d == null) continue; int len = g == null ? n : d.length, o = Math.min(bo, len); bo -= o; len -= o; if (b >= 0) len = (int) Math.min(len, b - p); if (len <= 0) { if (b >= 0 && p >= b) break; continue; } ByteBuffer w = ByteBuffer.wrap(d, o, len); while (w.hasRemaining()) k.write(w, p + (w.position() - o)); p += len; synchronized (s) { s.put("p", p); } l.da.addAndGet(len); if (l.huy) return; }
                } if (b < 0) return; if (p < b) throw new IOException("Kết nối bị ngắt giữa chừng.");
            } catch (IOException e) { if (e instanceof Ma q && q.c == 509) { l.goi.forEach(Call::cancel); throw new IOException("MEGA báo mạng này đã dùng hết lượng tải miễn phí. Hãy đợi vài giờ rồi bấm tải tiếp, phần đã tải vẫn giữ."); } if (l.huy) return; if (p > dau) lan = 0; if (++lan > 5) throw e; if (e instanceof Ma m && List.of(401, 403, 410, 509).contains(m.c) && (f.has("page") || f.has("mega"))) url[0] = link(f); Thread.sleep(Math.min(8000, 500L << lan)); } }
    }
    private static void tele(JSONObject s, JSONObject f, java.nio.channels.FileChannel k, Luot l) throws Exception { long b = s.getLong("b"), p = s.getLong("p"); for (int lan = 0; p < b && !l.huy; ) try { long vt = p - p % 524288; byte[] d = Base64.decode(Cau.hoi("tgChunk", new JSONObject(f.getJSONObject("tg").toString()).put("pos", vt), 90), 0); int o = (int) (p - vt), n = (int) Math.min(d.length - o, b - p); if (n <= 0) throw new IOException("Telegram trả thiếu dữ liệu."); ByteBuffer w = ByteBuffer.wrap(d, o, n); while (w.hasRemaining()) k.write(w, p + (w.position() - o)); p += n; synchronized (s) { s.put("p", p); } l.da.addAndGet(n); lan = 0; } catch (IOException e) { if (++lan > 5) throw e; Thread.sleep(1000L << lan); } }
    private static byte[] hex(String h) { byte[] b = new byte[h.length() / 2]; for (int i = 0; i < b.length; i++) b[i] = (byte) Integer.parseInt(h.substring(i * 2, i * 2 + 2), 16); return b; }

    /* Sau khi tải: giải nén nếu cần rồi nhập kho */
    private static final Pattern NEN = Pattern.compile(".*\\.(zip|rar|7z|tar|tgz|tar\\.gz|tar\\.xz|iso|zip\\.001|7z\\.001|rar\\.001)", 2);
    private static String[] phan(String n) { Matcher m = Pattern.compile("(.*)\\.part0*(\\d+)\\.rar", 2).matcher(n); if (m.matches()) return new String[]{m.group(1).toLowerCase(), m.group(2)}; m = Pattern.compile("(.*\\.(?:7z|zip|rar))\\.(\\d{3})", 2).matcher(n); return m.matches() ? new String[]{m.group(1).toLowerCase(), String.valueOf(Integer.parseInt(m.group(2)))} : null; }
    private static void nhap(JSONObject j, File f, String pw) throws Exception {
        String n = f.getName(); String[] ph = phan(n);
        if (tuGiai && ph != null) { // gom các phần về một chỗ khi đã tải đủ
            JSONObject dau = null; List<JSONObject> cung = new ArrayList<>(); synchronized (DS) { for (JSONObject x : DS.values()) { String[] q = phan(x.optString("name")); if (q != null && q[0].equals(ph[0]) && x.optString("sub").equals(j.optString("sub"))) { cung.add(x); if (q[1].equals("1")) dau = x; } } }
            synchronized (Tai.class) { for (JSONObject x : cung) if (x != j && x.optString("path").isEmpty()) { dat(j, "status", "done"); dat(j, "note", "Chờ đủ các phần rồi giải nén"); return; } if (dau == null) { dat(j, "status", "done"); dat(j, "note", "Thiếu phần đầu của bộ tệp nén"); return; }
                File g = new File(dau.getString("path")).getParentFile(); for (JSONObject x : cung) if (x != dau) { File a = new File(x.getString("path")), b = new File(g, a.getName()); if (!a.equals(b)) { if (!a.renameTo(b)) throw new IOException("Không gộp được các phần."); dat(x, "path", b.getPath()); } dat(x, "status", "done"); dat(x, "note", "Đã gộp vào phần đầu"); bao(x); } }
            giai(dau, pw); return;
        }
        if (tuGiai && NEN.matcher(n).matches()) { giai(j, pw); return; }
        if (j.has("bia")) Kho.ghiB64(new File(Kho.phu("bia-album"), Kho.ma(new File(Kho.nha(), sach2(j.optString("sub"))).getPath())), j.getString("bia")); int k = Kho.nhapKho(f, sach2(j.optString("sub"))); dat(j, "status", "done"); if (k > 0) { dat(j, "note", "Đã vào thư viện"); Kho.xoaHet(tam(j.getString("id"))); Cau.phat("library", new JSONObject()); } else dat(j, "note", "Không phải tệp nhạc");
    }
    private static Object giai(JSONObject j, String pw) throws Exception {
        String id = j.getString("id"); File f = new File(j.getString("path")), ra = new File(tam(id), "ra"); dat(j, "status", "extract"); dat(j, "needPw", false); dat(j, "note", null); bao(j); List<String> thu = new ArrayList<>(List.of("")); if (!pw.isEmpty()) thu.add(pw); thu.addAll(matKhau); String loi = "Tệp nén có mật khẩu"; boolean can = true;
        for (String m : new LinkedHashSet<>(thu)) {
            Kho.xoaHet(ra); ra.mkdirs(); Process p = new ProcessBuilder(Cau.ctx.getApplicationInfo().nativeLibraryDir + "/lib7z.so", "x", "-y", "-aou", "-bsp1", "-bb0", "-sccUTF-8", "-p" + m, "-o" + ra.getPath(), "--", f.getPath()).redirectErrorStream(true).start(); p.getOutputStream().close(); StringBuilder o = new StringBuilder(); byte[] b = new byte[4096]; int n; long t = 0; while ((n = p.getInputStream().read(b)) > 0) { String s = new String(b, 0, n, StandardCharsets.UTF_8); if (o.length() < 100000) o.append(s); Matcher q = Pattern.compile("(\\d+)%").matcher(s); if (q.find() && System.currentTimeMillis() - t > 400) { t = System.currentTimeMillis(); dat(j, "pct", Integer.parseInt(q.group(1))); bao(j); } }
            int c = p.waitFor(); if (c == 0 || c == 1) { int k = Kho.nhapKho(ra, sach(j.optString("sub").isEmpty() ? f.getName().replaceAll("(?i)(\\.part0*1)?\\.(zip|rar|7z|tar|tgz|iso)(\\.\\w+)?$", "") : j.optString("sub"))); Kho.xoaHet(ra); dat(j, "status", "done"); dat(j, "note", k > 0 ? "Đã giải nén " + k + " bài" : "Đã giải nén, không có tệp nhạc"); if (k > 0) Kho.xoaHet(tam(id)); if (!m.isEmpty()) Cau.phat("mat-khau", m); bao(j); Cau.phat("library", new JSONObject()); return null; }
            if (!Pattern.compile("wrong password|cannot open encrypted|enter password|headers error.*password", 2).matcher(o).find()) { can = false; loi = Pattern.compile("Missing volume|Unexpected end of (archive|data)", 2).matcher(o).find() ? "Thiếu phần của bộ tệp nén, hoặc tệp tải chưa đủ." : "Không giải nén được: tệp hỏng hoặc sai định dạng."; android.util.Log.w("TrongVeo", "7z " + c + " " + o); break; }
        } Kho.xoaHet(ra); dat(j, "status", "done"); dat(j, "needPw", can); dat(j, "note", can && !pw.isEmpty() ? "Mật khẩu chưa đúng" : loi); bao(j); return null;
    }
    static String sach(String s) { s = java.text.Normalizer.normalize(s == null ? "" : s, java.text.Normalizer.Form.NFC).replaceAll("[<>:\"/\\\\|?*\\x00-\\x1f]", "_").replaceAll("[. ]+$", ""); if (s.length() > 120) s = s.substring(0, 100) + s.substring(s.length() - 20); return s.isEmpty() ? "khong-ten" : s; }
    private static String sach2(String s) { return s.isEmpty() ? "" : sach(s); }
    private static String tenTu(String cd, HttpUrl u) {
        if (cd != null) { Matcher m = Pattern.compile("filename\\*\\s*=\\s*UTF-8''([^;]+)", 2).matcher(cd); if (m.find()) try { return URLDecoder.decode(m.group(1).replace("\"", "").replace("+", "%2B"), "UTF-8"); } catch (Exception ignored) { } m = Pattern.compile("filename\\s*=\\s*\"?([^\";]+)", 2).matcher(cd); if (m.find()) { String t = m.group(1).trim(); if (t.chars().anyMatch(x -> x > 255)) return t; String v = new String(t.getBytes(StandardCharsets.ISO_8859_1), StandardCharsets.UTF_8); return v.contains("\ufffd") ? t : v; } }
        List<String> p = u.pathSegments(); for (int i = p.size() - 1; i >= 0; i--) if (!p.get(i).isEmpty()) return p.get(i); return "tep-tai-ve";
    }
}
