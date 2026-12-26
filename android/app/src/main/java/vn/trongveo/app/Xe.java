package vn.trongveo.app;

import android.net.Uri;
import android.os.Bundle;
import androidx.annotation.OptIn;
import androidx.media3.common.*;
import androidx.media3.common.util.UnstableApi;
import androidx.media3.session.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.util.*;
import org.json.*;

/** Thư viện cho màn hình xe (Android Auto), đọc từ xe.json do giao diện ghi sẵn (desktop/core/xe.js) nên chạy được cả khi chưa mở ứng dụng trên điện thoại. */
@OptIn(markerClass = UnstableApi.class)
final class Xe {
    static final String GOC = "goc", TRON = "|*"; private static JSONObject dl; private static long luc;
    private static File tep(String k) { return new File(Cau.ctx.getFilesDir(), k + ".json"); }
    private static JSONObject doc(String k) { try { return new JSONObject(new String(Kho.docHet(tep(k)), StandardCharsets.UTF_8)); } catch (Exception e) { return new JSONObject(); } }
    private static void ghi(String k, String v) { File f = tep(k), t = new File(f + ".tam2"); try (FileOutputStream o = new FileOutputStream(t)) { o.write(v.getBytes(StandardCharsets.UTF_8)); } catch (IOException e) { return; } t.renameTo(f); }
    private static synchronized JSONObject dl() { long l = tep("xe").lastModified(); if (dl == null || l != luc) { dl = doc("xe"); luc = l; } return dl; }
    private static JSONArray o(String nhom, String k) { JSONObject n = dl().optJSONObject(nhom); return n == null ? null : n.optJSONArray(k); }
    /** Giao diện trên điện thoại đang mở và nhận lệnh được. */
    static boolean ui() { MainActivity a = MainActivity.toi; return a != null && a.sanSang; }

    static MediaItem goc() { return muc(GOC, "Trong Veo", "", "", true, false, false, MediaMetadata.MEDIA_TYPE_FOLDER_MIXED); }
    private static MediaItem muc(String id, String ten, String phu, String bia, boolean mo, boolean phat, boolean luoi, int loai) {
        MediaMetadata.Builder m = new MediaMetadata.Builder().setTitle(ten).setIsBrowsable(mo).setIsPlayable(phat).setMediaType(loai); if (!phu.isEmpty()) { m.setSubtitle(phu); m.setArtist(phu); }
        String t = switch (id) { case "nhac" -> "xe_nhac"; case "album" -> "xe_album"; case "danhsach" -> "xe_ds"; case "radio" -> "xe_radio"; default -> id.endsWith(TRON) ? "xe_tron" : null; };
        if (t != null) m.setArtworkUri(Uri.parse("android.resource://vn.trongveo.app/drawable/" + t)); else if (bia.length() == 20) m.setArtworkUri(Uri.parse("content://vn.trongveo.app.bia/" + bia));
        if (luoi) { Bundle b = new Bundle(); b.putInt(MediaConstants.EXTRAS_KEY_CONTENT_STYLE_BROWSABLE, MediaConstants.EXTRAS_VALUE_CONTENT_STYLE_GRID_ITEM); b.putInt(MediaConstants.EXTRAS_KEY_CONTENT_STYLE_PLAYABLE, MediaConstants.EXTRAS_VALUE_CONTENT_STYLE_LIST_ITEM); m.setExtras(b); }
        return new MediaItem.Builder().setMediaId(id).setMediaMetadata(m.build()).build();
    }
    /** Mã trên xe: "nút" để mở, "nút|bài" để phát nút đó từ bài này, "nút|*" để phát trộn. */
    static MediaItem mot(String id) {
        if (id.equals(GOC)) return goc(); int k = id.lastIndexOf('|'); String c = k < 0 ? id : id.substring(k + 1); JSONArray a;
        if ((a = o("nut", id)) != null) return muc(id, a.optString(0), a.optString(1), a.optString(3), true, false, "l".equals(a.optString(4)), id.startsWith("al:") ? MediaMetadata.MEDIA_TYPE_ALBUM : id.startsWith("ds:") ? MediaMetadata.MEDIA_TYPE_PLAYLIST : id.startsWith("ns:") ? MediaMetadata.MEDIA_TYPE_ARTIST : MediaMetadata.MEDIA_TYPE_FOLDER_MIXED);
        if (id.endsWith(TRON)) return muc(id, "Phát ngẫu nhiên", "", "", false, true, false, MediaMetadata.MEDIA_TYPE_PLAYLIST);
        if ((a = o("bai", c)) != null) return muc(id, a.optString(0), a.optString(1), a.optString(4), false, true, false, MediaMetadata.MEDIA_TYPE_MUSIC);
        if ((a = o("kenh", c)) != null) return muc(id, a.optString(0), a.optString(1), "", false, true, false, MediaMetadata.MEDIA_TYPE_RADIO_STATION); return null;
    }
    static List<MediaItem> con(String id, int trang, int co) {
        List<MediaItem> r = new ArrayList<>(); JSONArray n = o("nut", id), c = n == null ? null : n.optJSONArray(2);
        if (id.equals(GOC) && (c == null || c.length() == 0)) { r.add(muc("trong", "Chưa có nhạc", "Mở Trong Veo trên điện thoại một lần để nạp thư viện", "", true, false, false, MediaMetadata.MEDIA_TYPE_FOLDER_MIXED)); return r; } if (c == null) return r;
        boolean bai = c.length() > 1 && o("nut", c.optString(0)) == null && !id.equals("radio"); int d = bai ? 1 : 0, a = Math.max(0, trang) * co, het = (int) Math.min((long) a + co, c.length() + d);
        for (int i = a; i < het; i++) { String k = i < d ? "*" : c.optString(i - d); MediaItem m = mot(o("nut", k) != null ? k : id + "|" + k); if (m != null) r.add(m); } return r;
    }
    static String gon(String s) { return Normalizer.normalize(s, Normalizer.Form.NFD).replaceAll("\\p{M}+", "").replace('đ', 'd').replace('Đ', 'D').toLowerCase(Locale.ROOT).trim(); }
    private static boolean khop(String[] q, JSONArray a, int n) { StringBuilder b = new StringBuilder(); for (int i = 0; i < n; i++) b.append(a.optString(i)).append(' '); String h = gon(b.toString()); for (String w : q) if (!h.contains(w)) return false; return true; }
    /** Tìm không dấu: album, nghệ sĩ, danh sách trước, rồi tới bài. */
    static List<MediaItem> tim(String s) {
        List<MediaItem> r = new ArrayList<>(); String[] q = gon(s).split("\\s+"); JSONObject n = dl().optJSONObject("nut"), b = dl().optJSONObject("bai"); if (gon(s).isEmpty() || n == null || b == null) return r;
        for (Iterator<String> i = n.keys(); i.hasNext() && r.size() < 12; ) { String k = i.next(); if (k.matches("(?s)(al|ns|ds):.*") && khop(q, n.optJSONArray(k), k.startsWith("al:") ? 2 : 1)) r.add(mot(k)); }
        for (Iterator<String> i = b.keys(); i.hasNext() && r.size() < 80; ) { String k = i.next(); if (khop(q, b.optJSONArray(k), 3)) r.add(mot("tatca|" + k)); } return r;
    }

    /* Hàng đợi: cùng dạng với phien.json mà giao diện ghi { q: [{id} hoặc bài trực tuyến], i, s, tron, lap } */
    static JSONObject phien() { return doc("phien"); } static void ghiPhien(JSONObject f) { ghi("phien", f.toString()); }
    static JSONObject chon(String id, String noi) throws JSONException {
        if (noi != null && !noi.isEmpty()) { List<MediaItem> l = tim(noi); if (l.isEmpty()) return null; id = l.get(0).mediaId; } if (id.isEmpty()) id = "tatca" + TRON;
        if (o("nut", id) != null) id += "|"; int k = id.lastIndexOf('|'); if (k < 0) return null; String nut = id.substring(0, k), bai = id.substring(k + 1); JSONArray n = o("nut", nut), c = n == null ? null : n.optJSONArray(2); if (c == null || c.length() == 0) return null;
        if (o("kenh", bai) != null) return new JSONObject().put("q", new JSONArray().put(kenh(bai))).put("i", 0).put("s", 0).put("tron", false).put("lap", "off");
        List<String> l = new ArrayList<>(); for (int i = 0; i < c.length(); i++) if (o("bai", c.optString(i)) != null) l.add(c.optString(i)); if (l.isEmpty()) return null; boolean tron = bai.equals("*"); if (tron) Collections.shuffle(l);
        int i = tron || bai.isEmpty() ? 0 : Math.max(0, l.indexOf(bai)), a = Math.max(0, i - 200); JSONArray q = new JSONArray(); for (String x : l.subList(a, Math.min(l.size(), i + 800))) q.put(new JSONObject().put("id", x)); return new JSONObject().put("q", q).put("i", i - a).put("s", 0).put("tron", tron).put("lap", "off");
    }
    private static JSONObject kenh(String k) throws JSONException { JSONArray a = o("kenh", k); return new JSONObject().put("id", "radio:" + a.optString(3)).put("live", true).put("title", a.optString(0)).put("artist", a.optString(1)).put("nguon", new JSONArray().put("radioPlay").put(new JSONObject().put("url", a.optString(2)).put("uuid", a.optString(3)))); }
    /** Tham số phát cho NhacService; null nếu bài này phải có giao diện mới lấy được link (Telegram, đám mây…). */
    static JSONObject thamSo(JSONObject b) throws JSONException {
        if (b == null) return null; String id = b.optString("id"); JSONArray a = o("bai", id), n = b.optJSONArray("nguon"); if (a != null) return new JSONObject().put("url", id).put("ma", id).put("title", a.optString(0)).put("artist", a.optString(1)).put("album", a.optString(2));
        if (n == null || !"radioPlay".equals(n.optString(0))) return null; return new JSONObject().put("url", "tv:" + new JSONObject().put("url", n.getJSONObject(1).getString("url")).put("radio", true)).put("ma", id).put("title", b.optString("title")).put("artist", b.optString("artist")).put("album", "");
    }
    static int viTri(JSONObject f, String ma) { JSONArray q = f.optJSONArray("q"); int i = f.optInt("i"); if (q == null) return -1; if (q.optJSONObject(i) != null && q.optJSONObject(i).optString("id").equals(ma)) return i; for (int k = 0; k < q.length(); k++) if (q.optJSONObject(k).optString("id").equals(ma)) return k; return i; }
    /** Vị trí bài kế phát được từ i theo hướng d, hoặc -1. */
    static int ke(JSONObject f, int i, int d, boolean tuDong) throws JSONException { JSONArray q = f.optJSONArray("q"); if (q == null || q.length() == 0) return -1; String lap = f.optString("lap"); if (tuDong && lap.equals("one")) return i; for (int k = 1; k <= q.length(); k++) { int j = i + d * k; if (j < 0 || j >= q.length()) { if (!lap.equals("all")) return -1; j = Math.floorMod(j, q.length()); } if (thamSo(q.optJSONObject(j)) != null) return j; } return -1; }
    /** Lượt nghe khi giao diện không mở: cất lại, lần mở sau giao diện cộng vào. */
    static synchronized void daNghe(String id) { if (o("bai", id) == null) return; JSONArray a; try { a = new JSONArray(new String(Kho.docHet(tep("xe-nghe")), StandardCharsets.UTF_8)); } catch (Exception e) { a = new JSONArray(); } while (a.length() > 2000) a.remove(0); try { a.put(new JSONObject().put("id", id).put("t", System.currentTimeMillis())); } catch (JSONException ignored) { } ghi("xe-nghe", a.toString()); }
}
