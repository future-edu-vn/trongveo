package vn.trongveo.app;

import android.content.*;
import android.database.Cursor;
import android.graphics.*;
import android.media.*;
import android.net.Uri;
import android.os.*;
import android.provider.MediaStore;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;
import org.json.*;

/** Thư viện nhạc trên máy: danh sách lấy từ MediaStore, thông số lấy từ đầu tệp. */
final class Kho {
    static byte[] docHet(File f) throws IOException { try (InputStream i = new FileInputStream(f)) { return docHet(i, 1 << 28); } }
    static byte[] docHet(InputStream i, int max) throws IOException { ByteArrayOutputStream o = new ByteArrayOutputStream(); byte[] b = new byte[65536]; int n; while ((n = i.read(b)) > 0) { o.write(b, 0, n); if (o.size() > max) throw new IOException("Dữ liệu quá lớn."); } return o.toByteArray(); }
    static String ma(String s) { try { StringBuilder b = new StringBuilder(); for (byte x : MessageDigest.getInstance("SHA-1").digest(s.getBytes(StandardCharsets.UTF_8))) b.append(String.format("%02x", x)); return b.substring(0, 20); } catch (Exception e) { throw new RuntimeException(e); } }
    static File nha() { File f = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_MUSIC), "Trong Veo"); f.mkdirs(); return f; }
    static File phu(String ten) { File f = new File(Cau.ctx.getFilesDir(), ten); f.mkdirs(); return f; }

    static synchronized JSONArray quet(Context c) throws Exception {
        File cf = new File(c.getFilesDir(), "thong-so.json"); JSONObject cu = new JSONObject(); try { cu = new JSONObject(new String(docHet(cf), StandardCharsets.UTF_8)); } catch (Exception ignored) { } JSONObject moi = new JSONObject(); JSONArray out = new JSONArray();
        String[] cot = {MediaStore.Audio.Media.DATA, MediaStore.Audio.Media.TITLE, MediaStore.Audio.Media.ARTIST, MediaStore.Audio.Media.ALBUM, MediaStore.Audio.Media.DURATION, MediaStore.Audio.Media.SIZE, MediaStore.Audio.Media.TRACK, MediaStore.Audio.Media.YEAR, MediaStore.Audio.Media.DATE_ADDED, MediaStore.Audio.Media.DATE_MODIFIED, MediaStore.Audio.Media._ID};
        String nha = nha().getPath() + "/"; int dem = 0;
        try (Cursor q = c.getContentResolver().query(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, cot, MediaStore.Audio.Media.IS_MUSIC + "!=0 OR " + MediaStore.Audio.Media.DATA + " LIKE ?", new String[]{nha + "%"}, null)) {
            while (q != null && q.moveToNext()) {
                String p = q.getString(0); if (p == null || !new File(p).exists()) continue; String k = ma(p), dau = "3/" + q.getLong(9) + "/" + q.getLong(5); JSONObject t = cu.optJSONObject(k);
                if (t == null || !dau.equals(t.optString("dau"))) { t = thongSo(p); t.put("dau", dau); if (++dem % 40 == 0) Cau.phat("scan", new JSONObject().put("n", out.length()).put("t", q.getCount())); } moi.put(k, t);
                String ext = p.substring(p.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT), art = sach(q.getString(2)), al = q.getString(3), dir = new File(p).getParentFile().getName(); int tr = q.getInt(6); double d = q.getLong(4) / 1000.0; long sz = q.getLong(5);
                String f = t.optString("fmt", ext.toUpperCase(Locale.ROOT)); boolean ll = Set.of("FLAC", "WAV", "ALAC", "WavPack", "APE", "AIFF", "DSD").contains(f);
                out.put(new JSONObject().put("id", k).put("mid", q.getLong(10)).put("path", p).put("title", q.getString(1)).put("artist", art).put("album", al == null || al.equals("<unknown>") ? dir : al).put("albumArtist", "").put("dur", d).put("size", sz).put("trackNo", tr % 1000).put("disc", tr / 1000).put("year", q.getInt(7)).put("added", q.getLong(8) * 1000).put("genre", "").put("ext", ext).put("fmt", f).put("lossless", ll).put("sr", t.optInt("sr")).put("bits", ll ? t.optInt("bits") : 0).put("br", d > 0 ? Math.round(sz * 8 / d / 1000) : 0).put("cover", k));
            }
        }
        try (FileOutputStream o = new FileOutputStream(cf)) { o.write(moi.toString().getBytes(StandardCharsets.UTF_8)); } return out;
    }
    private static String sach(String s) { return s == null || s.equals("<unknown>") ? "" : s; }
    private static JSONObject thongSo(String p) throws JSONException {
        JSONObject o = new JSONObject(); String e = p.substring(p.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
        try (RandomAccessFile f = new RandomAccessFile(p, "r")) { byte[] b = new byte[64]; f.read(b);
            if (b[0] == 'I' && b[1] == 'D' && b[2] == '3') { f.seek(10 + ((b[6] & 127) << 21 | (b[7] & 127) << 14 | (b[8] & 127) << 7 | b[9] & 127)); f.read(b); }
            if (b[0] == 'f' && b[1] == 'L') return o.put("fmt", "FLAC").put("sr", (b[18] & 255) << 12 | (b[19] & 255) << 4 | (b[20] & 240) >> 4).put("bits", ((b[20] & 1) << 4 | (b[21] & 240) >> 4) + 1);
            if (b[0] == 'R' && b[8] == 'W') return o.put("fmt", "WAV").put("sr", (b[24] & 255) | (b[25] & 255) << 8 | (b[26] & 255) << 16).put("bits", b[34] & 255);
        } catch (IOException ignored) { }
        if (e.matches("m4a|m4b|mp4|alac")) { String[] m = GiaiMa.mp4(p); if (m != null) return o.put("fmt", switch (m[0]) { case "alac" -> "ALAC"; case "mp4a" -> "AAC"; case "ec-3", "ac-3", "ac-4" -> "Dolby"; case "fLaC" -> "FLAC"; case "Opus" -> "Opus"; case "enca", "drms" -> "Khóa"; default -> m[0].toUpperCase(Locale.ROOT); }).put("sr", Integer.parseInt(m[1])).put("bits", Integer.parseInt(m[2])); }
        o.put("fmt", switch (e) { case "mp3" -> "MP3"; case "opus" -> "Opus"; case "ogg", "oga" -> "OGG"; case "aac", "m4a" -> "AAC"; case "aif", "aiff" -> "AIFF"; case "ape" -> "APE"; case "wv" -> "WavPack"; case "wma" -> "WMA"; default -> e.toUpperCase(Locale.ROOT); });
        MediaExtractor x = new MediaExtractor(); try { x.setDataSource(p); for (int i = 0; i < x.getTrackCount(); i++) { MediaFormat m = x.getTrackFormat(i); String t = m.getString(MediaFormat.KEY_MIME); if (t == null || !t.startsWith("audio/")) continue; o.put("sr", m.getInteger(MediaFormat.KEY_SAMPLE_RATE)); if (t.equals("audio/alac")) o.put("fmt", "ALAC").put("bits", m.containsKey("bits-per-sample") ? m.getInteger("bits-per-sample") : 16); break; } } catch (Exception ignored) { } finally { x.release(); } return o;
    }

    static byte[] bia(Context c, String k) throws Exception {
        if (!k.matches("[0-9a-f]{20}")) return null; File f = new File(new File(c.getCacheDir(), "bia"), k); if (f.exists()) return f.length() == 0 ? null : docHet(f);
        File ri = new File(phu("bia-rieng"), k); String p = ri.exists() ? null : duong(c, k); byte[] b = ri.exists() ? docHet(ri) : null; if (p != null) { MediaMetadataRetriever r = new MediaMetadataRetriever(); try { r.setDataSource(p); b = r.getEmbeddedPicture(); } catch (Exception ignored) { } finally { r.release(); } File s = new File(phu("bia-album"), ma(new File(p).getParent())); if (b == null && s.exists()) b = docHet(s); }
        f.getParentFile().mkdirs(); if (b != null) { BitmapFactory.Options o = new BitmapFactory.Options(); o.inJustDecodeBounds = true; BitmapFactory.decodeByteArray(b, 0, b.length, o); int n = 1; while (Math.min(o.outWidth, o.outHeight) / (n * 2) >= 500) n *= 2; o = new BitmapFactory.Options(); o.inSampleSize = n; Bitmap m = BitmapFactory.decodeByteArray(b, 0, b.length, o); if (m == null) b = null; else { ByteArrayOutputStream z = new ByteArrayOutputStream(); m.compress(Bitmap.CompressFormat.JPEG, 86, z); b = z.toByteArray(); } }
        try (FileOutputStream o = new FileOutputStream(f)) { if (b != null) o.write(b); } return b;
    }
    /** Ảnh bìa người dùng chọn thêm, chỉ giữ trong ứng dụng; b = null thì trở về bìa gốc. */
    static void ghiBia(Context c, String k, String b) throws IOException { if (!k.matches("[0-9a-f]{20}")) throw new IOException("Mã bài sai."); File r = new File(phu("bia-rieng"), k); if (b == null) r.delete(); else ghiB64(r, b); new File(new File(c.getCacheDir(), "bia"), k).delete(); }
    private static final Map<String, String> DUONG = new java.util.concurrent.ConcurrentHashMap<>();
    static String duong(Context c, String k) { if (!DUONG.containsKey(k)) try (Cursor q = c.getContentResolver().query(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, new String[]{MediaStore.Audio.Media.DATA}, null, null, null)) { while (q != null && q.moveToNext()) { String p = q.getString(0); if (p != null) DUONG.put(ma(p), p); } } return DUONG.get(k); }

    static JSONArray xoa(MainActivity a, JSONArray paths) throws Exception { // trả về các đường dẫn đã xóa được
        JSONArray ok = new JSONArray(); List<Uri> u = new ArrayList<>(); List<String> con = new ArrayList<>(); ContentResolver r = a.getContentResolver();
        for (int i = 0; i < paths.length(); i++) { String p = paths.getString(i); Uri m = null; try (Cursor q = r.query(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, new String[]{"_id"}, MediaStore.Audio.Media.DATA + "=?", new String[]{p}, null)) { if (q != null && q.moveToFirst()) m = ContentUris.withAppendedId(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, q.getLong(0)); } if (m != null) { u.add(m); con.add(p); } }
        if (u.isEmpty()) return ok;
        if (Build.VERSION.SDK_INT >= 30) { if (a.goiSender(MediaStore.createTrashRequest(r, u, true).getIntentSender()) != null) for (String p : con) ok.put(p); }
        else for (int i = 0; i < u.size(); i++) { new File(con.get(i)).delete(); if (!new File(con.get(i)).exists()) { r.delete(u.get(i), null, null); ok.put(con.get(i)); } } return ok;
    }
    static String loi(Context c, String p) throws IOException {
        File f = new File(phu("loi"), ma(p) + ".lrc"); if (f.exists()) return new String(docHet(f), StandardCharsets.UTF_8); try { f = new File(p.replaceAll("\\.[^.]+$", ".lrc")); if (f.canRead()) return new String(docHet(f), StandardCharsets.UTF_8); } catch (IOException ignored) { }
        if (p.toLowerCase(Locale.ROOT).endsWith(".flac")) try (RandomAccessFile r = new RandomAccessFile(p, "r")) { byte[] h = new byte[4]; r.readFully(h); if (h[0] != 'f') return null; while (true) { int x = r.read(), n = r.read() << 16 | r.read() << 8 | r.read(); if (x < 0 || n < 0) return null; if ((x & 127) == 4 && n < 4 << 20) { byte[] b = new byte[n]; r.readFully(b); java.nio.ByteBuffer v = java.nio.ByteBuffer.wrap(b).order(java.nio.ByteOrder.LITTLE_ENDIAN); v.position(v.getInt() + 4); int k = v.getInt(); while (k-- > 0) { byte[] s = new byte[v.getInt()]; v.get(s); String t = new String(s, StandardCharsets.UTF_8); int e = t.indexOf('='); if (e > 0 && t.substring(0, e).toUpperCase(Locale.ROOT).matches("LYRICS|UNSYNCEDLYRICS")) return t.substring(e + 1); } return null; } if ((x & 128) != 0) return null; r.seek(r.getFilePointer() + n); } } catch (Exception ignored) { } return null;
    }
    static void ghiLoi(Context c, String p, String s) throws IOException { try (FileOutputStream o = new FileOutputStream(new File(phu("loi"), ma(p) + ".lrc"))) { o.write(s.getBytes(StandardCharsets.UTF_8)); } }

    /** Chuyển nhạc từ thư mục tạm vào Music/Trong Veo, giữ cấu trúc thư mục con; ảnh bìa và lời cất riêng vì Android không cho để trong Music. */
    static int nhapKho(File goc, String album) throws IOException {
        List<File> l = new ArrayList<>(); duyet(goc, l); List<String> quet = new ArrayList<>(); Map<File, File> thu = new HashMap<>(); File nha = new File(nha(), album);
        for (File f : l) if (f.getName().matches("(?i).*\\.(flac|wav|m4a|m4b|aac|mp3|opus|ogg|oga|wma|aiff?|ape|wv|dsf|dff|tta|tak)")) {
            String rel = goc.isFile() ? "" : goc.toURI().relativize(f.getParentFile().toURI()).getPath(); File d = new File(nha, rel); d.mkdirs(); thu.put(f.getParentFile(), d); String n = f.getName(), t = n.substring(0, n.lastIndexOf('.')), e = n.substring(n.lastIndexOf('.')); File x = new File(d, n); for (int i = 2; x.exists(); i++) x = new File(d, t + " (" + i + ")" + e);
            if (n.matches(GiaiMa.NGOAI)) { x = new File(d, t + ".flac"); for (int i = 2; x.exists(); i++) x = new File(d, t + " (" + i + ").flac"); File tm = File.createTempFile("doi", ".flac", Cau.ctx.getCacheDir()); try { GiaiMa.doi(f.getPath(), tm); chep(tm, x); } finally { tm.delete(); } } // Android không cho để WavPack, APE… trong thư mục Music, nên lưu bản FLAC
            else chep(f, x);
            quet.add(x.getPath()); File lrc = new File(f.getParentFile(), t + ".lrc"); if (lrc.exists()) chep(lrc, new File(phu("loi"), ma(x.getPath()) + ".lrc"));
        }
        for (var e : thu.entrySet()) { File bia = null; for (File d : new File[]{e.getKey(), e.getKey().getParentFile()}) { File[] a = d == null ? null : d.listFiles((z, n) -> n.matches("(?i).*\\.(jpe?g|png|webp)")); if (a == null || a.length == 0) continue; for (File x : a) if (x.getName().matches("(?i)(cover|folder|front|album|bia).*")) { bia = x; break; } if (bia == null) bia = a[0]; break; } if (bia != null) chep(bia, new File(phu("bia-album"), ma(e.getValue().getPath()))); }
        if (!quet.isEmpty()) { var c = new java.util.concurrent.CountDownLatch(quet.size()); MediaScannerConnection.scanFile(Cau.ctx, quet.toArray(new String[0]), null, (p, u) -> c.countDown()); try { c.await(15, java.util.concurrent.TimeUnit.SECONDS); } catch (InterruptedException ignored) { } } return quet.size();
    }
    static void duyet(File f, List<File> o) { if (f.isFile()) o.add(f); File[] a = f.listFiles(); if (a != null) for (File x : a) duyet(x, o); }
    static void xoaHet(File f) { File[] a = f.listFiles(); if (a != null) for (File x : a) xoaHet(x); f.delete(); }
    static void ghiB64(File f, String b) throws IOException { try (FileOutputStream o = new FileOutputStream(f)) { o.write(android.util.Base64.decode(b, 0)); } }
    private static void chep(File a, File b) throws IOException { try (InputStream i = new FileInputStream(a); OutputStream o = new FileOutputStream(b)) { byte[] z = new byte[1 << 18]; int n; while ((n = i.read(z)) > 0) o.write(z, 0, n); } catch (IOException e) { b.delete(); throw e; } }
}
