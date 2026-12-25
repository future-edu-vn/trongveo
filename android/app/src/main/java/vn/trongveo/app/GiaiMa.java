package vn.trongveo.app;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

/** Giải mã bằng FFmpeg đóng kèm cho các định dạng điện thoại không tự phát được: ALAC, WavPack, APE, AIFF, DSD, TTA, TAK… ra FLAC, không mất dữ liệu (trừ DSD phải đổi sang PCM). */
final class GiaiMa {
    private static final Map<String, Object> KHOA = new ConcurrentHashMap<>();
    static final String NGOAI = "(?i).*\\.(wv|ape|aiff?|dsf|dff|tta|tak)";
    private static final Set<String> MA = Set.of("alac", "mp4a", "ec-3", "ac-3", "ac-4", "fLaC", "Opus", "enca", "drms", ".mp3", "mha1", "mhm1", "dtsc", "mlpa");

    /** Mã âm thanh thật bên trong tệp MP4/M4A: {mã, tần số, số bit}; đuôi .m4a không cho biết là AAC hay ALAC. */
    static String[] mp4(String p) {
        try (RandomAccessFile f = new RandomAccessFile(p, "r")) {
            long n = f.length(), o = 0; byte[] h = new byte[4];
            while (o + 8 <= n) {
                f.seek(o); long z = f.readInt() & 0xffffffffL; f.readFully(h); String t = new String(h, StandardCharsets.ISO_8859_1); if (z == 1) z = f.readLong(); if (z == 0) z = n - o; if (z < 8) return null;
                if (t.equals("moov")) { byte[] b = new byte[(int) Math.min(z, 48 << 20)]; f.seek(o); f.readFully(b); return stsd(b); } o += z;
            }
        } catch (IOException ignored) { } return null;
    }
    private static int tim(byte[] b, String s, int tu) { byte[] k = s.getBytes(StandardCharsets.ISO_8859_1); for (int i = Math.max(0, tu); i + k.length <= b.length; i++) { int j = 0; while (j < k.length && b[i + j] == k[j]) j++; if (j == k.length) return i; } return -1; }
    private static String[] stsd(byte[] b) {
        for (int s = tim(b, "stsd", 0); s >= 0 && s + 48 < b.length; s = tim(b, "stsd", s + 4)) { String c = new String(b, s + 16, 4, StandardCharsets.ISO_8859_1); if (!MA.contains(c)) continue; int sr = (b[s + 44] & 255) << 8 | b[s + 45] & 255, bit = 16;
            if (c.equals("alac")) { int k = tim(b, "alac", s + 20); if (k > 0 && k + 32 <= b.length) { bit = b[k + 13] & 255; sr = (b[k + 28] & 255) << 24 | (b[k + 29] & 255) << 16 | (b[k + 30] & 255) << 8 | b[k + 31] & 255; } } return new String[]{c, String.valueOf(sr), String.valueOf(bit)}; } return null;
    }
    static boolean can(String p) { if (p.matches(NGOAI)) return true; if (!p.matches("(?i).*\\.(m4a|m4b|mp4|alac)")) return false; String[] m = mp4(p); return m != null && m[0].equals("alac"); }
    /** Đường dẫn phát được: chính tệp đó, hoặc bản FLAC tạm. */
    static String duong(String p, boolean ep) throws IOException {
        if (!ep && !can(p)) return p; String[] m = mp4(p); if (m != null && (m[0].equals("enca") || m[0].equals("drms"))) throw new IOException("Tệp này bị khóa bản quyền, chỉ phát được trong ứng dụng đã mua.");
        File d = new File(Cau.ctx.getCacheDir(), "giai-ma"), f = new File(d, Kho.ma(p + new File(p).lastModified()) + ".flac"); d.mkdirs();
        synchronized (KHOA.computeIfAbsent(f.getName(), k -> new Object())) { if (!f.exists()) { don(d); doi(p, f); } f.setLastModified(System.currentTimeMillis()); } return f.getPath();
    }
    private static void don(File d) { File[] a = d.listFiles((x, n) -> n.endsWith(".flac")); if (a == null || a.length < 12) return; Arrays.sort(a, Comparator.comparingLong(File::lastModified)); for (int i = 0; i < a.length - 11; i++) a[i].delete(); }
    static void doi(String vao, File ra) throws IOException {
        File t = new File(ra.getPath() + ".tam"); List<String> l = new ArrayList<>(List.of(Cau.ctx.getApplicationInfo().nativeLibraryDir + "/libffmpeg.so", "-hide_banner", "-nostdin", "-v", "error", "-y", "-i", vao, "-map", "0:a:0", "-map_metadata", "0", "-c:a", "flac", "-compression_level", "2"));
        if (vao.matches("(?i).*\\.(dsf|dff)")) l.addAll(List.of("-ar", "176400")); l.addAll(List.of("-f", "flac", t.getPath())); long luc = System.currentTimeMillis();
        Process p = new ProcessBuilder(l).redirectErrorStream(true).start(); p.getOutputStream().close(); String o = new String(Kho.docHet(p.getInputStream(), 1 << 20), StandardCharsets.UTF_8); int c; try { c = p.waitFor(); } catch (InterruptedException e) { p.destroy(); throw new InterruptedIOException(); }
        NhacService.ghi("FFmpeg đổi " + vao.substring(vao.lastIndexOf('.') + 1) + ": mã " + c + ", " + (System.currentTimeMillis() - luc) + " ms"); if (c != 0 || t.length() < 100) { t.delete(); NhacService.ghi(o.replace(vao, "…").trim()); throw new IOException("Không giải mã được tệp này: tệp hỏng hoặc định dạng lạ."); } if (!t.renameTo(ra)) throw new IOException("Không ghi được tệp tạm.");
    }
}
