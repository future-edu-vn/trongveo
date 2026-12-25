package vn.trongveo.app;

import java.io.*;
import java.nio.ByteBuffer;
import java.util.*;
import java.util.zip.*;
import javax.crypto.Cipher;
import javax.crypto.spec.*;
import okhttp3.*;
import org.json.*;

/** Đọc một đoạn của tệp ở xa, hoặc một bài nằm trong tệp .zip ở xa, để phát ngay mà không tải cả tệp. */
final class NgheXa {
    static InputStream mo(JSONObject o, long tu, long dai) throws IOException {
        JSONObject z = o.optJSONObject("z"); if (z == null) return doan(o, tu, tu + dai); long a = z.optLong("a"); if (z.optInt("m") == 0) return doan(o, a + tu, a + tu + dai); return Bung.lay(o, z).doc(tu, tu + dai);
    }
    /** Đoạn [a, b) của tệp gốc, đã giải mã nếu là tệp MEGA. */
    static InputStream doan(JSONObject o, long a, long b) throws IOException {
        JSONObject cr = o.optJSONObject("crypt"); long p = cr == null ? a : a - a % 16; Request.Builder q = new Request.Builder().url(o.optString("url") + (cr == null ? "" : "/" + p + "-" + (b - 1))).header("User-Agent", Cau.UA).header("Accept-Encoding", "identity"); if (cr == null) q.header("Range", "bytes=" + a + "-" + (b - 1));
        JSONObject h = o.optJSONObject("headers"); if (h != null) for (Iterator<String> i = h.keys(); i.hasNext(); ) { String n = i.next(); q.header(n, h.optString(n)); }
        Call c = Cau.HTTP.newCall(q.build()); Response r = c.execute(); if (cr == null ? r.code() != 206 : !r.isSuccessful()) { r.close(); throw new IOException(r.code() == 509 ? "MEGA báo mạng này đã dùng hết lượng tải miễn phí." : "Máy chủ trả lỗi " + r.code() + "."); } InputStream in = r.body().byteStream();
        if (cr != null) try { byte[] iv = new byte[16]; System.arraycopy(hex(cr.getString("nonce")), 0, iv, 0, 8); ByteBuffer.wrap(iv).putLong(8, p / 16); Cipher g = Cipher.getInstance("AES/CTR/NoPadding"); g.init(Cipher.DECRYPT_MODE, new SecretKeySpec(hex(cr.getString("key")), "AES"), new IvParameterSpec(iv)); in = new javax.crypto.CipherInputStream(in, g); for (long k = a - p; k > 0; k--) if (in.read() < 0) throw new EOFException(); } catch (JSONException | java.security.GeneralSecurityException e) { r.close(); throw new IOException(e); }
        return new FilterInputStream(in) { @Override public int read(byte[] d, int f, int n) throws IOException { return in.read(d, f, n); } @Override public void close() { c.cancel(); r.close(); } };
    }
    private static byte[] hex(String h) { byte[] b = new byte[h.length() / 2]; for (int i = 0; i < b.length; i++) b[i] = (byte) Integer.parseInt(h.substring(i * 2, i * 2 + 2), 16); return b; }

    /** Bài bị nén trong .zip: bung dần ra tệp tạm, phần nào có rồi thì phát phần đó. */
    private static final class Bung {
        private static final LinkedHashMap<String, Bung> DS = new LinkedHashMap<>(16, .75f, true); private static boolean sach;
        final File tep; private long co; private boolean xong, bo; private IOException loi; private InputStream mang;
        static synchronized Bung lay(JSONObject o, JSONObject z) throws IOException {
            File d = new File(Cau.ctx.getCacheDir(), "nghe-xa"); if (!sach) { sach = true; Kho.xoaHet(d); } d.mkdirs(); JSONObject m = o.optJSONObject("m"), f = m == null ? null : m.optJSONObject("file"); String k = Kho.ma((f != null ? f.optString("mega") + f.optString("page") + f.optString("url") : m == null ? o.optString("url") : m.optString("tu")) + "|" + z.optLong("a")); Bung x = DS.get(k);
            if (x != null) synchronized (x) { if (x.loi == null) return x; } if (x != null) { DS.remove(k).huy(); } for (Iterator<Bung> i = DS.values().iterator(); i.hasNext(); ) { Bung y = i.next(); boolean dang; synchronized (y) { dang = !y.xong; } if (DS.size() > 6 || dang && dem() > 1) { i.remove(); y.huy(); } }
            x = new Bung(new File(d, k + "-" + System.nanoTime())); DS.put(k, x); Bung v = x; Cau.VIEC.execute(() -> v.chay(o, z)); return x;
        }
        private static int dem() { int n = 0; for (Bung y : DS.values()) synchronized (y) { if (!y.xong && y.loi == null) n++; } return n; }
        Bung(File f) { tep = f; }
        private void chay(JSONObject o, JSONObject z) {
            long a = z.optLong("a"), het = a + z.optLong("c"), p = a, u = z.optLong("u"); Inflater inf = new Inflater(true); byte[] v = new byte[1 << 16], r = new byte[1 << 17]; int lan = 0;
            try (RandomAccessFile f = new RandomAccessFile(tep, "rw")) {
                while (!inf.finished() && !bo) {
                    try { InputStream in = doan(o, p, het); synchronized (this) { mang = in; } try { int n; while (!inf.finished() && !bo && (n = in.read(v)) > 0) { p += n; lan = 0; inf.setInput(v, 0, n); int k; while ((k = inf.inflate(r)) > 0) { f.write(r, 0, k); synchronized (this) { co += k; notifyAll(); } } } } finally { in.close(); } if (p >= het && !inf.finished()) { inf.setInput(new byte[1]); int k; while ((k = inf.inflate(r)) > 0) { f.write(r, 0, k); synchronized (this) { co += k; notifyAll(); } } if (!inf.finished()) throw new DataFormatException("thiếu"); } }
                    catch (IOException e) { if (bo) return; if (++lan > 4) throw e; Thread.sleep(400L << lan); }
                } synchronized (this) { if (co != u) loi = new IOException("Bài này trong tệp nén bị hỏng."); else xong = true; notifyAll(); }
            } catch (Exception e) { synchronized (this) { loi = e instanceof IOException i ? i : new IOException("Bài này trong tệp nén bị hỏng."); notifyAll(); } } finally { inf.end(); if (bo) tep.delete(); }
        }
        void huy() { InputStream m; synchronized (this) { bo = true; m = mang; if (loi == null) loi = new IOException("Đã dừng."); notifyAll(); } if (m != null) Cau.VIEC.execute(() -> { try { m.close(); } catch (IOException ignored) { } }); tep.delete(); }
        InputStream doc(long a, long b) { return new InputStream() {
            long p = a; RandomAccessFile f;
            @Override public int read() throws IOException { byte[] x = new byte[1]; return read(x, 0, 1) < 0 ? -1 : x[0] & 255; }
            @Override public int read(byte[] d, int i, int n) throws IOException { if (p >= b) return -1; long c; synchronized (Bung.this) { while (co <= p && loi == null && !xong) try { Bung.this.wait(); } catch (InterruptedException e) { Thread.currentThread().interrupt(); throw new InterruptedIOException(); } if (co <= p) { if (loi != null) throw loi; return -1; } c = co; } if (f == null) { f = new RandomAccessFile(tep, "r"); f.seek(p); } int k = f.read(d, i, (int) Math.min(n, Math.min(b, c) - p)); if (k > 0) p += k; return k; }
            @Override public void close() throws IOException { if (f != null) f.close(); }
        }; }
    }
}
