package vn.trongveo.thuxe;

import android.app.Instrumentation;
import android.content.ComponentName;
import android.graphics.*;
import android.media.*;
import android.media.browse.MediaBrowser;
import android.media.session.*;
import android.net.Uri;
import android.os.*;
import java.io.*;
import java.util.*;
import java.util.concurrent.*;

/** Làm đúng các bước Android Auto làm: nối, mở thư viện, lấy ảnh bìa, phát, chuyển bài, tìm bằng giọng nói. */
public class Thu extends Instrumentation {
    private final Handler H = new Handler(Looper.getMainLooper()); private MediaBrowser b; private MediaController c; private String chi;
    @Override public void onCreate(Bundle a) { super.onCreate(a); chi = a.getString("chi", ""); start(); }
    private void in(String s) { Bundle x = new Bundle(); x.putString("xe", s); sendStatus(0, x); }
    interface Dk { boolean ok() throws Exception; }
    private void cho(String ten, int giay, Dk d) throws Exception { long h = SystemClock.elapsedRealtime() + giay * 1000L; while (!d.ok()) { if (SystemClock.elapsedRealtime() > h) throw new Exception("hết giờ: " + ten + " | " + dang()); Thread.sleep(150); } }
    private String dang() { if (c == null) return "chưa nối"; PlaybackState s = c.getPlaybackState(); return tua() + " / " + (s == null ? "?" : s.getState() + " @" + s.getPosition() + " " + s.getErrorMessage()); }
    private String tua() { MediaMetadata m = c.getMetadata(); CharSequence t = m == null ? null : m.getText(MediaMetadata.METADATA_KEY_TITLE); return t == null ? "" : t.toString(); }
    private boolean phat() { PlaybackState s = c.getPlaybackState(); return s != null && s.getState() == PlaybackState.STATE_PLAYING; }
    private List<MediaBrowser.MediaItem> con(String id) throws Exception { CompletableFuture<List<MediaBrowser.MediaItem>> f = new CompletableFuture<>(); H.post(() -> b.subscribe(id, new MediaBrowser.SubscriptionCallback() { @Override public void onChildrenLoaded(String p, List<MediaBrowser.MediaItem> l) { f.complete(l); } @Override public void onError(String p) { f.completeExceptionally(new Exception("lỗi mở " + p)); } })); List<MediaBrowser.MediaItem> l = f.get(20, TimeUnit.SECONDS); H.post(() -> b.unsubscribe(id)); return l; }
    private static String ten(MediaBrowser.MediaItem m) { return String.valueOf(m.getDescription().getTitle()); }
    private static void dung(boolean x, String s) throws Exception { if (!x) throw new Exception(s); }
    @Override public void onStart() {
        Bundle kq = new Bundle(); try {
            CompletableFuture<Boolean> f = new CompletableFuture<>(); H.post(() -> { b = new MediaBrowser(getTargetContext(), new ComponentName("vn.trongveo.app", "vn.trongveo.app.NhacService"), new MediaBrowser.ConnectionCallback() { @Override public void onConnected() { f.complete(true); } @Override public void onConnectionFailed() { f.complete(false); } }, null); b.connect(); });
            dung(f.get(30, TimeUnit.SECONDS), "không nối được"); c = new MediaController(getTargetContext(), b.getSessionToken()); List<MediaBrowser.MediaItem> g = con(b.getRoot()); StringBuilder s = new StringBuilder("gốc:"); for (var m : g) s.append(' ').append(ten(m)).append(','); in(s.toString()); dung(g.size() >= 2 && g.size() <= 4, "số mục gốc " + g.size());
            if (chi.equals("tieptuc")) { c.getTransportControls().play(); cho("phát tiếp", 25, this::phat); in("phát tiếp: " + tua()); xong(kq, "DAT"); return; }
            MediaBrowser.MediaItem al = null; for (var m : g) if (ten(m).equals("Album")) al = m; dung(al != null, "thiếu Album"); List<MediaBrowser.MediaItem> A = con(al.getMediaId()); in("album: " + A.size()); dung(A.size() > 1, "ít album"); int bia = 0;
            for (var m : A) { Uri u = m.getDescription().getIconUri(); if (u != null) try (InputStream i = getTargetContext().getContentResolver().openInputStream(u)) { if (BitmapFactory.decodeStream(i) != null) bia++; } catch (IOException ignored) { } } in("ảnh bìa đọc được: " + bia); dung(bia > 0, "không đọc được ảnh bìa nào");
            MediaBrowser.MediaItem nut = null; for (var m : g) if (ten(m).equals("Bài hát")) nut = m; List<MediaBrowser.MediaItem> N = con(nut.getMediaId()); List<MediaBrowser.MediaItem> B = con(N.get(0).getMediaId()); in(ten(N.get(0)) + ": " + B.size() + " dòng, đầu là " + ten(B.get(0))); dung(B.size() > 5 && B.get(0).isPlayable() && ten(B.get(0)).equals("Phát ngẫu nhiên"), "thiếu dòng phát ngẫu nhiên");
            String t2 = ten(B.get(2)), t3 = ten(B.get(3)), t4 = ten(B.get(4)); c.getTransportControls().playFromMediaId(B.get(2).getMediaId(), null); cho("phát " + t2, 25, () -> phat() && tua().equals(t2)); in("phát: " + tua()); Thread.sleep(2500); long p = c.getPlaybackState().getPosition(); dung(p > 0 || phat(), "không chạy");
            c.getTransportControls().skipToNext(); cho("bài kế " + t3, 25, () -> phat() && tua().equals(t3)); in("bài kế: " + tua()); Thread.sleep(2500);
            long dai = c.getMetadata().getLong(MediaMetadata.METADATA_KEY_DURATION); c.getTransportControls().seekTo(Math.max(0, dai - 2500)); cho("tự sang " + t4, 25, () -> phat() && tua().equals(t4)); in("hết bài tự sang: " + tua());
            c.getTransportControls().skipToPrevious(); cho("lùi " + t3, 25, () -> phat() && tua().equals(t3)); in("lùi: " + tua());
            c.getTransportControls().playFromSearch("hai yen", null); cho("tìm hai yen", 25, () -> phat() && String.valueOf(c.getMetadata().getText(MediaMetadata.METADATA_KEY_ARTIST)).equals("Hải Yến")); in("tìm bằng giọng nói: " + tua() + " của Hải Yến");
            c.getTransportControls().playFromMediaId(B.get(0).getMediaId(), null); Thread.sleep(3000); cho("phát trộn", 25, this::phat); in("phát trộn: " + tua()); if (chi.equals("mo")) { xong(kq, "DAT"); return; } c.getTransportControls().pause(); cho("dừng", 10, () -> !phat()); xong(kq, "DAT");
        } catch (Throwable e) { in("LỖI " + e.getMessage()); xong(kq, "HONG"); }
    }
    private void xong(Bundle k, String s) { k.putString("ketqua", s); H.post(() -> { if (b != null && b.isConnected()) b.disconnect(); }); finish(-1, k); }
}
