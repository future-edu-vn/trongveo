package vn.trongveo.app;

import android.app.PendingIntent;
import android.content.*;
import android.media.audiofx.*;
import android.net.Uri;
import android.os.*;
import android.util.Base64;
import androidx.annotation.*;
import androidx.media3.common.*;
import androidx.media3.common.util.UnstableApi;
import androidx.media3.datasource.*;
import androidx.media3.datasource.okhttp.OkHttpDataSource;
import androidx.media3.exoplayer.*;
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory;
import androidx.media3.extractor.DefaultExtractorsFactory;
import androidx.media3.extractor.metadata.icy.IcyInfo;
import androidx.media3.session.*;
import com.google.common.collect.ImmutableList;
import com.google.common.util.concurrent.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.*;
import org.json.*;

/** Phát nhạc nền. Hàng đợi do giao diện giữ; ở đây chỉ có bài đang phát và bài kế để phát liền mạch.
 *  Khi giao diện không mở (đang dùng trên xe, hoặc bấm nút tai nghe) thì tự đi tiếp theo phien.json, xem lớp Xe. */
@OptIn(markerClass = UnstableApi.class)
public class NhacService extends MediaLibraryService {
    private static ExoPlayer may; private static MediaLibrarySession phien; private static final Map<String, JSONObject> NGUON = new ConcurrentHashMap<>(); private static int so;
    private static DynamicsProcessing dp; private static Equalizer eqCu; private static JSONObject eqDat; private static float am = 1;

    private static ExoPlayer may() {
        if (may != null) return may;
        DataSource.Factory web = new OkHttpDataSource.Factory((okhttp3.Call.Factory) Cau.HTTP).setUserAgent(Cau.UA), goc = new DefaultDataSource.Factory(Cau.ctx, web);
        // KHÔNG bật setEnableAudioFloatOutput: Media3 sẽ yêu cầu bộ giải mã xuất số thực, nhiều máy trả sai dữ liệu (rè, rồi mất tiếng)
        may = new ExoPlayer.Builder(Cau.ctx, new DefaultRenderersFactory(Cau.ctx) {
            @Override protected androidx.media3.exoplayer.audio.AudioSink buildAudioSink(@NonNull Context c, boolean so, boolean toc) { return new androidx.media3.exoplayer.audio.DefaultAudioSink.Builder(c).setEnableFloatOutput(false).setEnableAudioTrackPlaybackParams(toc).setAudioProcessors(new androidx.media3.common.audio.AudioProcessor[]{new androidx.media3.exoplayer.audio.TeeAudioProcessor(DO)}).build(); }
        // Bộ giải mã FLAC của Samsung (c2.sec) trả sai kiểu dữ liệu trong một số trường hợp: luôn thử bộ của Android gốc trước, bộ của hãng chỉ để dự phòng
        }.setMediaCodecSelector((mime, kin, ham) -> { List<androidx.media3.exoplayer.mediacodec.MediaCodecInfo> l = new ArrayList<>(androidx.media3.exoplayer.mediacodec.MediaCodecSelector.DEFAULT.getDecoderInfos(mime, kin, ham)); if (mime.startsWith("audio/")) l.sort(Comparator.comparingInt(x -> x.name.startsWith("c2.android.") || x.name.startsWith("OMX.google.") ? 0 : x.name.toLowerCase(Locale.ROOT).matches("(c2|omx)\\.sec\\..*") ? 2 : 1)); return l; })
        .setEnableDecoderFallback(true)).setMediaSourceFactory(new DefaultMediaSourceFactory(() -> new Nguon(goc), new DefaultExtractorsFactory().setConstantBitrateSeekingEnabled(true)))
            .setAudioAttributes(new androidx.media3.common.AudioAttributes.Builder().setUsage(C.USAGE_MEDIA).setContentType(C.AUDIO_CONTENT_TYPE_MUSIC).build(), true).setHandleAudioBecomingNoisy(true).setWakeMode(C.WAKE_MODE_NETWORK).build();
        may.addAnalyticsListener(new androidx.media3.exoplayer.analytics.AnalyticsListener() {
            @Override public void onAudioDecoderInitialized(@NonNull EventTime t, @NonNull String ten, long a, long b) { ghi("bộ giải mã " + ten); }
            @Override public void onAudioInputFormatChanged(@NonNull EventTime t, @NonNull Format f, @Nullable DecoderReuseEvaluation d) { ghi("nguồn " + Format.toLogString(f)); }
            @Override public void onAudioTrackInitialized(@NonNull EventTime t, @NonNull androidx.media3.exoplayer.audio.AudioSink.AudioTrackConfig c) { ghi("đầu ra kiểu " + c.encoding + ", " + c.sampleRate + " Hz, đệm " + c.bufferSize + (c.offload ? ", offload" : "")); }
            @Override public void onAudioUnderrun(@NonNull EventTime t, int n, long ms, long tu) { ghi("hụt đệm " + n + " (" + ms + " ms)"); }
            @Override public void onAudioSinkError(@NonNull EventTime t, @NonNull Exception e) { ghi("lỗi đầu ra " + e); }
            @Override public void onAudioCodecError(@NonNull EventTime t, @NonNull Exception e) { ghi("lỗi giải mã " + e); }
        });
        may.addListener(new Player.Listener() {
            @Override public void onPlaybackSuppressionReasonChanged(int r) { ghi("hệ thống chặn phát: " + r); }
            @Override public void onIsPlayingChanged(boolean p) { ghi((p ? "đang phát" : "ngừng") + " ở " + may.getCurrentPosition() / 1000 + " giây, trạng thái " + may.getPlaybackState()); bao(); nhip(); if (p) { hong = 0; sapKe(); } }
            @Override public void onPlayWhenReadyChanged(boolean p, int r) { bao(); }
            @Override public void onPlaybackStateChanged(int s) { bao(); if (s == Player.STATE_ENDED) { Cau.phat("a-het", new JSONObject()); if (!Xe.ui()) { nghe(); doi(1, true); } } }
            @Override public void onMediaItemTransition(@Nullable MediaItem m, int r) { if (r == Player.MEDIA_ITEM_TRANSITION_REASON_AUTO && m != null) { if (may.getCurrentMediaItemIndex() > 0) may.removeMediaItems(0, may.getCurrentMediaItemIndex()); if (!Xe.ui()) nghe(); DANG = SAP; SAP = null; Cau.phat("a-sang", new JSONObject()); sapKe(); } else if (r == Player.MEDIA_ITEM_TRANSITION_REASON_PLAYLIST_CHANGED && XE != null) { JSONObject f = XE; XE = null; Cau.phat("a-xe", f); } }
            @Override public void onTracksChanged(@NonNull Tracks t) {
                if (t.isEmpty() || t.isTypeSelected(C.TRACK_TYPE_AUDIO)) return; StringBuilder b = new StringBuilder(); for (Tracks.Group g : t.getGroups()) if (g.getType() == C.TRACK_TYPE_AUDIO) for (int i = 0; i < g.length; i++) b.append(b.length() > 0 ? ", " : "").append(g.getTrackFormat(i).sampleMimeType); cuu(b.length() > 0 ? b.toString() : "không có âm thanh");
            }
            @Override public void onPlayerError(@NonNull PlaybackException e) { ghi("lỗi " + e.getErrorCodeName()); if (e.errorCode >= 3000 && e.errorCode < 5000) { cuu(e.getErrorCodeName()); return; } boQua(); try { Throwable c = e.getCause(); Cau.phat("a-loi", new JSONObject().put("m", c == null ? e.getErrorCodeName() : e.getErrorCodeName() + ": " + c.getMessage())); } catch (JSONException ignored) { } }
            @Override public void onMetadata(@NonNull Metadata m) { for (int i = 0; i < m.length(); i++) if (m.get(i) instanceof IcyInfo x && x.title != null && !x.title.isEmpty()) try { Cau.phat("icy", x.title); MediaItem k = may.getCurrentMediaItem(); if (k != null) may.replaceMediaItem(may.getCurrentMediaItemIndex(), k.buildUpon().setMediaMetadata(k.mediaMetadata.buildUpon().setArtist(x.title).build()).build()); } catch (Exception ignored) { } }
            @Override public void onAudioSessionIdChanged(int id) { eq(); }
        });
        return may;
    }
    /** Giữ khoảng 1 giây âm thanh vừa giải mã để tự kiểm tra: im lặng, hoặc rè (nhiều bước nhảy lớn giữa hai mẫu liền nhau). */
    private static final byte[] VONG = new byte[1 << 18]; private static int vtV, soV, tanV, kenhV; private static long tongV;
    private static final androidx.media3.exoplayer.audio.TeeAudioProcessor.AudioBufferSink DO = new androidx.media3.exoplayer.audio.TeeAudioProcessor.AudioBufferSink() {
        @Override public void flush(int hz, int kenh, int kieu) { tomTat(); synchronized (VONG) { tanV = hz; kenhV = kenh; vtV = soV = 0; } }
        @Override public void handleBuffer(@NonNull java.nio.ByteBuffer b) { synchronized (VONG) { tongV += b.remaining(); while (b.hasRemaining()) { int n = Math.min(b.remaining(), VONG.length - vtV); b.get(VONG, vtV, n); vtV = (vtV + n) % VONG.length; soV = Math.min(VONG.length, soV + n); } } }
    };
    private static long lucGhi; private static void tomTat() { if (soV < 40000) return; try { JSONObject o = doTieng(); ghi("mức tiếng " + o.get("muc") + ", bước nhảy " + o.get("nhay") + "/" + o.get("mau") + ", đã nhận " + tongV / 1024 + " KB"); } catch (JSONException ignored) { } }
    private static String BAN() { try { return Cau.ctx.getPackageManager().getPackageInfo(Cau.ctx.getPackageName(), 0).versionName; } catch (Exception e) { return "?"; } }
    static JSONObject doTieng() throws JSONException {
        byte[] d; int hz, k; synchronized (VONG) { hz = tanV; k = Math.max(1, kenhV); int n = soV - soV % (2 * k); d = new byte[n]; for (int i = 0; i < n; i++) d[i] = VONG[Math.floorMod(vtV - n + i, VONG.length)]; }
        int m = d.length / 2 / k, tr = 0, nhay = 0; double t = 0; byte[] mot = new byte[m * 2]; for (int i = 0; i < m; i++) { int o = i * 2 * k; short s = (short) (d[o] & 255 | d[o + 1] << 8); mot[i * 2] = d[o]; mot[i * 2 + 1] = d[o + 1]; t += (double) s * s; if (i > 0 && Math.abs(s - tr) > 20000) nhay++; tr = s; }
        return new JSONObject().put("hz", hz).put("muc", m == 0 ? 0 : Math.round(Math.sqrt(t / m))).put("nhay", nhay).put("mau", m).put("tong", tongV).put("pcm", Base64.encodeToString(mot, Base64.NO_WRAP));
    }
    /** Mức hai kênh trong khoảng 50 ms vừa giải mã, 0 đến 1, cho đồng hồ VU. */
    static JSONArray vu(boolean pho) throws JSONException { double[] t = new double[2]; int m; synchronized (VONG) { int k = Math.max(1, kenhV), n = Math.min(soV, tanV / 20 * 2 * k); n -= n % (2 * k); m = n / 2 / k; for (int i = 0; i < m; i++) for (int c = 0; c < 2; c++) { int o = Math.floorMod(vtV - n + i * 2 * k + (k > 1 ? c * 2 : 0), VONG.length); short s = (short) (VONG[o] & 255 | VONG[(o + 1) % VONG.length] << 8); t[c] += (double) s * s; } } JSONArray r = new JSONArray().put(m == 0 ? 0 : Math.sqrt(t[0] / m) / 32768).put(m == 0 ? 0 : Math.sqrt(t[1] / m) / 32768); if (pho) pho(r); return r; }
    /** Thêm 32 dải phổ (dB) của 2048 mẫu mới nhất, cùng cách chia dải với bản Windows. */
    private static void pho(JSONArray r) throws JSONException { final int N = 2048; double[] x = new double[N], y = new double[N]; int hz; synchronized (VONG) { int k = Math.max(1, kenhV); hz = tanV; if (soV < N * 2 * k || hz == 0) { for (int i = 0; i < 32; i++) r.put(-120); return; } for (int i = 0; i < N; i++) { double s = 0; for (int c = 0; c < Math.min(2, k); c++) { int o = Math.floorMod(vtV - (N - i) * 2 * k + c * 2, VONG.length); s += (short) (VONG[o] & 255 | VONG[(o + 1) % VONG.length] << 8); } x[i] = s / Math.min(2, k) / 32768 * (.42 - .5 * Math.cos(2 * Math.PI * i / N) + .08 * Math.cos(4 * Math.PI * i / N)); } }
        for (int i = 1, j = 0; i < N; i++) { int b = N >> 1; for (; (j & b) != 0; b >>= 1) j ^= b; j ^= b; if (i < j) { double q = x[i]; x[i] = x[j]; x[j] = q; } }
        for (int d = 2; d <= N; d <<= 1) for (int h = d / 2, k = 0; k < h; k++) { double c = Math.cos(-2 * Math.PI * k / d), s = Math.sin(-2 * Math.PI * k / d); for (int i = k; i < N; i += d) { double a = x[i + h] * c - y[i + h] * s, b = x[i + h] * s + y[i + h] * c; x[i + h] = x[i] - a; y[i + h] = y[i] - b; x[i] += a; y[i] += b; } }
        double w = hz / (double) N; for (int i = 0; i < 32; i++) { int a = Math.max(1, (int) (45 * Math.pow(340, i / 32.0) / w)), b = Math.min(N / 2 - 1, Math.max(a, (int) (45 * Math.pow(340, (i + 1) / 32.0) / w) - 1)); double m = 0; for (int k = a; k <= b; k++) m = Math.max(m, x[k] * x[k] + y[k] * y[k]); r.put(Math.max(-120, Math.round(100 * Math.log10(m / N / N + 1e-12)) / 10.0)); } }
    private static final ArrayDeque<String> NK = new ArrayDeque<>();
    static void ghi(String s) { synchronized (NK) { NK.add(new java.text.SimpleDateFormat("HH:mm:ss", Locale.ROOT).format(new Date()) + " " + s); if (NK.size() > 80) NK.poll(); } }
    /** Thông tin kỹ thuật để gửi khi báo lỗi phát nhạc. Không có tên bài, đường dẫn hay tài khoản. */
    static String chanDoan() { String t = ""; try { JSONObject o = doTieng(); t = "\ntiếng sau giải mã: " + o.get("hz") + " Hz, mức " + o.get("muc") + ", bước nhảy " + o.get("nhay") + "/" + o.get("mau") + ", đã nhận " + o.get("tong") + " byte"; } catch (JSONException ignored) { } synchronized (NK) { return Build.MANUFACTURER + " " + Build.MODEL + ", Android " + Build.VERSION.RELEASE + ", bản " + BAN() + ", âm lượng máy " + ((android.media.AudioManager) Cau.ctx.getSystemService(Context.AUDIO_SERVICE)).getStreamVolume(android.media.AudioManager.STREAM_MUSIC) + ", âm lượng app " + am + ", equalizer " + (eqDat != null && eqDat.optBoolean("on") ? "bật" : "tắt") + t + "\n" + String.join("\n", NK); } }
    private static final Runnable NHIP = () -> { bao(); nhip(); if (SystemClock.elapsedRealtime() - lucGhi > 10000) { lucGhi = SystemClock.elapsedRealtime(); tomTat(); } }; private static void nhip() { Cau.UI.removeCallbacks(NHIP); if (may != null && may.isPlaying()) Cau.UI.postDelayed(NHIP, 400); }
    private static JSONObject tt() { try { long d = may().getDuration(); return new JSONObject().put("cur", may.getCurrentPosition() / 1000.0).put("dur", d == C.TIME_UNSET || may.isCurrentMediaItemLive() ? 0 : d / 1000.0).put("on", may.getPlayWhenReady() && may.getPlaybackState() != Player.STATE_IDLE && may.getPlaybackState() != Player.STATE_ENDED).put("play", may.isPlaying()); } catch (JSONException e) { throw new RuntimeException(e); } }
    private static void bao() { Cau.phat("a-tt", tt()); }

    private static MediaItem muc(JSONObject p, boolean ep) throws Exception {
        String u = p.getString("url"); Uri uri; if (u.startsWith("tv:")) { String k = "n" + ++so; NGUON.put(k, new JSONObject(u.substring(3))); JSONObject o = NGUON.get(k); uri = o.optBoolean("radio") ? Uri.parse(o.getString("url")) : Uri.parse("tv://" + k + "/" + Uri.encode(o.optString("name", "a"))); } else { String f = Kho.duong(Cau.ctx, u); if (f == null) throw new IOException("Không tìm thấy tệp."); uri = Uri.fromFile(new File(GiaiMa.duong(f, ep))); if (ep) EP.add(u); }
        MediaMetadata.Builder m = new MediaMetadata.Builder().setTitle(p.optString("title")).setArtist(p.optString("artist")).setAlbumTitle(p.optString("album")); if (!u.startsWith("tv:")) { byte[] b = Kho.bia(Cau.ctx, u); if (b != null) m.setArtworkData(b, MediaMetadata.PICTURE_TYPE_FRONT_COVER); }
        return new MediaItem.Builder().setUri(uri).setMediaId(u).setMediaMetadata(m.build()).build();
    }
    /** Chạy trên luồng giao diện và trả kết quả về luồng gọi. */
    private static final java.util.concurrent.atomic.AtomicInteger LUOT = new java.util.concurrent.atomic.AtomicInteger(); private static final Set<String> EP = ConcurrentHashMap.newKeySet(); private static volatile JSONObject DANG, SAP;
    /** Máy không có bộ giải mã cho bài đang phát: đổi bằng FFmpeg rồi phát lại; nguồn trực tuyến thì báo cho người nghe thay vì chạy im lặng. */
    private static void cuu(String lydo) {
        MediaItem k = may.getCurrentMediaItem(); if (k == null) return; String u = k.mediaId; int n = LUOT.get(); JSONObject p = DANG != null && u.equals(DANG.optString("url")) ? DANG : SAP; ghi("không phát được: " + lydo); may.pause();
        if (u.startsWith("tv:") || EP.contains(u) || p == null) { boQua(); try { Cau.phat("a-loi", new JSONObject().put("m", u.startsWith("tv:") ? "Điện thoại không giải mã trực tuyến được định dạng này (" + lydo + "). Hãy tải về để nghe." : lydo)); } catch (JSONException ignored) { } return; }
        Cau.VIEC.execute(() -> { try { MediaItem m = muc(p, true); Cau.UI.post(() -> { if (LUOT.get() == n && may != null) { may.setMediaItem(m); may.prepare(); may.play(); } }); } catch (Exception e) { boQua(); try { Cau.phat("a-loi", new JSONObject().put("m", Cau.vi(e))); } catch (JSONException ignored) { } } });
    }
    static Object lenh(String l, JSONObject p) throws Exception {
        int luot = l.equals("phat") ? LUOT.incrementAndGet() : LUOT.get(); MediaItem m = l.equals("phat") || l.equals("sapPhat") && p.has("url") ? muc(p, EP.contains(p.getString("url"))) : null; FutureTask<Object> t = new FutureTask<>(() -> {
            ExoPlayer x = may(); if (m != null && LUOT.get() != luot) return tt(); if (l.equals("phat")) DANG = p; if (l.equals("sapPhat")) SAP = p; if (l.equals("trangThai")) { JSONObject o = tt(); return may.getMediaItemCount() > 0 && DANG != null ? o.put("ma", DANG.optString("ma")) : o; } switch (l) {
                case "phat": x.setMediaItem(m, (long) (p.optDouble("tu", 0) * 1000)); x.prepare(); x.play(); Cau.ctx.startService(new Intent(Cau.ctx, NhacService.class)); break;
                case "sapPhat": if (x.getMediaItemCount() > 1) x.removeMediaItems(1, x.getMediaItemCount()); if (m != null && x.getMediaItemCount() == 1) x.addMediaItem(m); break;
                case "dung": x.pause(); break;
                case "tiep": if (x.getPlaybackState() == Player.STATE_IDLE) x.prepare(); if (x.getPlaybackState() == Player.STATE_ENDED) x.seekTo(0); x.play(); break;
                case "tua": x.seekTo((long) (p.getDouble("s") * 1000)); break;
                case "am": am = (float) p.getDouble("v"); x.setVolume(am); break;
                case "eq": eqDat = p; eq(); break;
            } return tt(); }); Cau.UI.post(t); try { return t.get(60, TimeUnit.SECONDS); } catch (ExecutionException e) { throw (Exception) e.getCause(); }
    }
    /* ---- Điều khiển từ xe, tai nghe, khi giao diện không mở ---- */
    private static JSONObject XE; private static int hong;
    private static void nghe() { JSONObject d = DANG; if (d != null) Cau.VIEC.execute(() -> Xe.daNghe(d.optString("ma"))); }
    /** Giao diện vừa đóng: tự lo bài kế. */
    static void matUi() { if (may != null && may.isPlaying()) sapKe(); }
    /** Chuẩn bị sẵn bài kế để chuyển liền mạch, và ghi lại vị trí hàng đợi. */
    private static void sapKe() { if (Xe.ui() || DANG == null || may == null) return; JSONObject d = DANG; int n = LUOT.get(); boolean them = may.getMediaItemCount() == 1; Cau.VIEC.execute(() -> { try { JSONObject f = Xe.phien(); int i = Xe.viTri(f, d.optString("ma")); if (i < 0) return; if (i != f.optInt("i") || f.optDouble("s") > 0) Xe.ghiPhien(f.put("i", i).put("s", 0)); int k = Xe.ke(f, i, 1, true); JSONObject p = k < 0 || !them ? null : Xe.thamSo(f.getJSONArray("q").getJSONObject(k)); if (p == null || p.getString("url").startsWith("tv:")) return; MediaItem m = muc(p, EP.contains(p.getString("url"))); Cau.UI.post(() -> { if (LUOT.get() == n && DANG == d && may != null && may.getMediaItemCount() == 1 && !Xe.ui()) { SAP = p; may.addMediaItem(m); } }); } catch (Exception e) { ghi("bài kế: " + e.getMessage()); } }); }
    /** Bài này hỏng mà không có giao diện để báo: sang bài khác, nhiều nhất ba lần liền. */
    private static void boQua() { if (!Xe.ui() && ++hong <= 3) Cau.UI.postDelayed(() -> doi(1, false), 600); }
    private static void doi(int d, boolean tuDong) {
        if (d < 0 && may.getCurrentPosition() > 4000) { may.seekTo(0); return; } JSONObject g = DANG; if (g == null) return; long s = may.getCurrentPosition();
        Cau.VIEC.execute(() -> { try { JSONObject f = Xe.phien(); int i = Xe.viTri(f, g.optString("ma")), k = i < 0 ? -1 : Xe.ke(f, i, d, tuDong); if (k < 0) { if (d < 0) Cau.UI.post(() -> may.seekTo(0)); else if (!tuDong) Cau.UI.post(() -> may.pause()); return; } MediaItem m = batDau(f.put("i", k).put("s", 0)); Cau.UI.post(() -> { if (may == null) return; may.setMediaItem(m); may.prepare(); may.play(); }); } catch (Exception e) { ghi("đổi bài: " + e.getMessage()); boQua(); } });
    }
    /** Đặt hàng đợi mới do xe chọn; trả về bài cần phát. Giao diện (nếu mở) nhận lại hàng đợi khi bài bắt đầu. */
    private static MediaItem batDau(JSONObject f) throws Exception { JSONObject p = Xe.thamSo(f.getJSONArray("q").optJSONObject(f.optInt("i"))); if (p == null) throw new IOException("Mở Trong Veo trên điện thoại để nghe bài này."); int n = LUOT.incrementAndGet(); MediaItem m = muc(p, EP.contains(p.getString("url"))); if (LUOT.get() != n) throw new IOException("Đã chọn bài khác."); if (!Xe.ui()) Xe.ghiPhien(f); FutureTask<Object> t = new FutureTask<>(() -> { DANG = p; SAP = null; XE = Xe.ui() ? f : null; am = 1; may().setVolume(1); return null; }); Cau.UI.post(t); t.get(10, TimeUnit.SECONDS); return m; }
    static void xeMoi() { Cau.UI.post(() -> { if (phien != null) for (String k : new String[]{Xe.GOC, "nhac", "album", "danhsach", "radio"}) phien.notifyChildrenChanged(k, Integer.MAX_VALUE, null); }); }
    private static <T> ListenableFuture<T> viec(Callable<T> c) { return Futures.submit(c, Cau.VIEC); }
    private static final MediaLibrarySession.Callback GOI = new MediaLibrarySession.Callback() {
        @Override public @NonNull ListenableFuture<LibraryResult<MediaItem>> onGetLibraryRoot(@NonNull MediaLibrarySession s, @NonNull MediaSession.ControllerInfo c, @Nullable LibraryParams p) { return Futures.immediateFuture(LibraryResult.ofItem(Xe.goc(), p)); }
        @Override public @NonNull ListenableFuture<LibraryResult<MediaItem>> onGetItem(@NonNull MediaLibrarySession s, @NonNull MediaSession.ControllerInfo c, @NonNull String id) { return viec(() -> { MediaItem m = Xe.mot(id); return m == null ? LibraryResult.ofError(SessionError.ERROR_BAD_VALUE) : LibraryResult.ofItem(m, null); }); }
        @Override public @NonNull ListenableFuture<LibraryResult<ImmutableList<MediaItem>>> onGetChildren(@NonNull MediaLibrarySession s, @NonNull MediaSession.ControllerInfo c, @NonNull String id, int trang, int co, @Nullable LibraryParams p) { return viec(() -> LibraryResult.ofItemList(Xe.con(id, trang, co), p)); }
        @Override public @NonNull ListenableFuture<LibraryResult<Void>> onSearch(@NonNull MediaLibrarySession s, @NonNull MediaSession.ControllerInfo c, @NonNull String q, @Nullable LibraryParams p) { return viec(() -> { int n = Xe.tim(q).size(); Cau.UI.post(() -> s.notifySearchResultChanged(c, q, n, p)); return LibraryResult.ofVoid(); }); }
        @Override public @NonNull ListenableFuture<LibraryResult<ImmutableList<MediaItem>>> onGetSearchResult(@NonNull MediaLibrarySession s, @NonNull MediaSession.ControllerInfo c, @NonNull String q, int trang, int co, @Nullable LibraryParams p) { return viec(() -> { List<MediaItem> l = Xe.tim(q); int a = (int) Math.min((long) trang * co, l.size()); return LibraryResult.ofItemList(l.subList(a, (int) Math.min((long) a + co, l.size())), p); }); }
        @Override public @NonNull ListenableFuture<MediaSession.MediaItemsWithStartPosition> onSetMediaItems(@NonNull MediaSession s, @NonNull MediaSession.ControllerInfo c, @NonNull List<MediaItem> l, int i, long tu) { return viec(() -> { MediaItem m = l.get(Math.max(0, Math.min(i, l.size() - 1))); JSONObject f = Xe.chon(m.mediaId, m.requestMetadata.searchQuery); if (f == null) throw new IOException("Không tìm thấy bài."); return new MediaSession.MediaItemsWithStartPosition(ImmutableList.of(batDau(f)), 0, 0); }); }
        @Override public @NonNull ListenableFuture<MediaSession.MediaItemsWithStartPosition> onPlaybackResumption(@NonNull MediaSession s, @NonNull MediaSession.ControllerInfo c) { return viec(() -> { JSONObject f = Xe.phien(); JSONArray q = f.optJSONArray("q"); if (q == null || Xe.thamSo(q.optJSONObject(f.optInt("i"))) == null) f = Xe.chon("", null); if (f == null) throw new IOException("Chưa có bài nào."); return new MediaSession.MediaItemsWithStartPosition(ImmutableList.of(batDau(f)), 0, (long) (f.optDouble("s", 0) * 1000)); }); }
    };
    private static void eq() { // Android 9 trở lên: 10 dải đúng tần số; cũ hơn: ghép vào số dải máy có
        try { if (dp != null) { dp.release(); dp = null; } if (eqCu != null) { eqCu.release(); eqCu = null; } if (eqDat == null || !eqDat.optBoolean("on") || may == null || may.getAudioSessionId() == C.AUDIO_SESSION_ID_UNSET) return; JSONArray g = eqDat.getJSONArray("g"); double max = 0; for (int i = 0; i < 10; i++) max = Math.max(max, g.getDouble(i)); int[] hz = {31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000};
            if (Build.VERSION.SDK_INT >= 28) { DynamicsProcessing.Eq q = new DynamicsProcessing.Eq(true, true, 10); for (int i = 0; i < 10; i++) q.setBand(i, new DynamicsProcessing.EqBand(true, i == 9 ? 20000 : (float) (hz[i] * 1.414), (float) g.getDouble(i))); dp = new DynamicsProcessing(0, may.getAudioSessionId(), new DynamicsProcessing.Config.Builder(DynamicsProcessing.VARIANT_FAVOR_FREQUENCY_RESOLUTION, 2, true, 10, false, 0, false, 0, false).setPreEqAllChannelsTo(q).setInputGainAllChannelsTo((float) (eqDat.optDouble("pre", 0) - max)).build()); dp.setEnabled(true); }
            else { eqCu = new Equalizer(0, may.getAudioSessionId()); short[] r = eqCu.getBandLevelRange(); for (short b = 0; b < eqCu.getNumberOfBands(); b++) { double f = eqCu.getCenterFreq(b) / 1000.0; int k = 0; for (int i = 1; i < 10; i++) if (Math.abs(Math.log(hz[i] / f)) < Math.abs(Math.log(hz[k] / f))) k = i; eqCu.setBandLevel(b, (short) Math.max(r[0], Math.min(r[1], (g.getDouble(k) - max) * 100))); } eqCu.setEnabled(true); }
        } catch (Exception e) { android.util.Log.w("TrongVeo", "equalizer", e); }
    }

    @Override public void onCreate() {
        super.onCreate(); Cau.khoiDong(this); if (eqDat == null) try { eqDat = new JSONObject(new String(Kho.docHet(new File(getFilesDir(), "cai-dat.json")), StandardCharsets.UTF_8)).optJSONObject("eq"); } catch (Exception ignored) { }
        Player x = new ForwardingPlayer(may()) {
            @Override public @NonNull Commands getAvailableCommands() { return super.getAvailableCommands().buildUpon().addAll(COMMAND_SEEK_TO_NEXT, COMMAND_SEEK_TO_PREVIOUS, COMMAND_SEEK_TO_NEXT_MEDIA_ITEM, COMMAND_SEEK_TO_PREVIOUS_MEDIA_ITEM).build(); }
            @Override public boolean isCommandAvailable(int c) { return getAvailableCommands().contains(c); }
            @Override public void seekToNext() { if (Xe.ui()) Cau.phat("a-lenh", "next"); else doi(1, false); } @Override public void seekToNextMediaItem() { seekToNext(); }
            @Override public void seekToPrevious() { if (Xe.ui()) Cau.phat("a-lenh", "prev"); else doi(-1, false); } @Override public void seekToPreviousMediaItem() { seekToPrevious(); }
        };
        setMediaNotificationProvider(new DefaultMediaNotificationProvider.Builder(this).build()); phien = new MediaLibrarySession.Builder(this, x, GOI).setSessionActivity(PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE)).build(); addSession(phien);
    }
    @Override public MediaLibrarySession onGetSession(@NonNull MediaSession.ControllerInfo c) { return phien; }
    @Override public void onTaskRemoved(@Nullable Intent i) { if (may != null && may.isPlaying() && phien != null) for (MediaSession.ControllerInfo c : phien.getConnectedControllers()) if (phien.isAutoCompanionController(c) || phien.isAutomotiveController(c)) return; if (may != null) may.pause(); stopSelf(); } // đang nối với xe thì vẫn phát tiếp
    @Override public void onDestroy() { if (phien != null) { phien.release(); phien = null; } if (may != null) { may.release(); may = null; } super.onDestroy(); }

    /** tv://: link có kèm header riêng, hoặc tệp Telegram lấy từng khúc qua giao diện. */
    private static final class Nguon implements DataSource {
        final DataSource goc; private JSONObject o; private DataSpec sp; private long vt, con; private byte[] kh; private int i; private DataSource dang; private InputStream xa; private final List<TransferListener> tl = new ArrayList<>(); Nguon(DataSource.Factory f) { goc = f.createDataSource(); }
        @Override public void addTransferListener(@NonNull TransferListener t) { goc.addTransferListener(t); }
        @Override public long open(@NonNull DataSpec s) throws IOException {
            sp = s; o = "tv".equals(s.uri.getScheme()) ? NGUON.get(s.uri.getHost()) : null; if (o == null) { dang = goc; return goc.open(s); } JSONObject t = o.optJSONObject("tg"); xa = null;
            if (o.optBoolean("xa") && !o.optBoolean("lien")) { dang = null; JSONObject z = o.optJSONObject("z"); long d = z == null ? o.optLong("size") : z.optLong("u"); vt = s.position; if (vt > d) throw new DataSourceException(PlaybackException.ERROR_CODE_IO_READ_POSITION_OUT_OF_RANGE); con = s.length == C.LENGTH_UNSET ? d - vt : Math.min(s.length, d - vt); if (con > 0) xa = NgheXa.mo(o, vt, con); return con; }
            if (t == null) { Map<String, String> h = new HashMap<>(s.httpRequestHeaders); JSONObject H = o.optJSONObject("headers"); if (H != null) for (Iterator<String> k = H.keys(); k.hasNext(); ) { String n = k.next(); h.put(n, H.optString(n)); } dang = goc; return goc.open(s.buildUpon().setUri(o.optString("url")).setHttpRequestHeaders(h).build()); }
            dang = null; long z = o.optLong("size"); vt = s.position; if (vt > z) throw new DataSourceException(PlaybackException.ERROR_CODE_IO_READ_POSITION_OUT_OF_RANGE); con = s.length == C.LENGTH_UNSET ? z - vt : Math.min(s.length, z - vt); kh = null; return con;
        }
        @Override public int read(@NonNull byte[] b, int f, int n) throws IOException { if (dang != null) return dang.read(b, f, n); if (con <= 0) return C.RESULT_END_OF_INPUT; if (xa != null) { int k = xa.read(b, f, (int) Math.min(n, con)); if (k < 0) throw new EOFException("Kết nối bị ngắt giữa chừng."); vt += k; con -= k; return k; } if (kh == null || i >= kh.length) { long p = vt - vt % 524288; try { kh = Base64.decode(Cau.hoi("tgChunk", new JSONObject(o.getJSONObject("tg").toString()).put("pos", p), 60), 0); } catch (JSONException e) { throw new IOException(e); } i = (int) (vt - p); if (i >= kh.length) throw new EOFException(); } int k = (int) Math.min(Math.min(n, con), kh.length - i); System.arraycopy(kh, i, b, f, k); i += k; vt += k; con -= k; return k; }
        @Override public @Nullable Uri getUri() { return dang != null && o == null ? dang.getUri() : sp == null ? null : sp.uri; }
        @Override public @NonNull Map<String, List<String>> getResponseHeaders() { return dang != null ? dang.getResponseHeaders() : Map.of(); }
        @Override public void close() throws IOException { if (dang != null) dang.close(); dang = null; kh = null; if (xa != null) { xa.close(); xa = null; } }
    }
}
