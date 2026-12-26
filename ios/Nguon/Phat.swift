import AVFoundation
import MediaPlayer
import UIKit

/// Phát nhạc nền. Cùng bộ lệnh với bản Android (NhacService.java). AVPlayer giữ bài đang phát và bài kế để chuyển liền mạch;
/// khi app ở nền hoặc chỉ có CarPlay thì tự đi tiếp theo phien.json, vì phần giao diện web bị iOS cho ngủ.
enum Phat {
  static let may = AVQueuePlayer(); private static let G = Nghe(); private static var luot = 0, dang: Js?, sap: Js?, mucSap: AVPlayerItem?, mucDang: AVPlayerItem?, XE: Js?, hong = 0, ep = Set<String>(), henGio: Timer?, hetBai = false, doiNen = false, daHet = false, theo: [NSKeyValueObservation] = [], ttMuc: NSKeyValueObservation?, nhip: Timer?, dangNap: Double?
  private final class Nghe: NSObject, AVPlayerItemMetadataOutputPushDelegate { func metadataOutput(_ o: AVPlayerItemMetadataOutput, didOutputTimedMetadataGroups g: [AVTimedMetadataGroup], from t: AVPlayerItemTrack?) { if let s = g.last?.items.first(where: { $0.commonKey == .commonKeyTitle || $0.identifier == .icyMetadataStreamTitle })?.stringValue, !s.isEmpty { Cau.phat("icy", s); icy = s; man() } } }
  private static var icy: String?, nk: [String] = []
  static func ghi(_ s: String) { let f = DateFormatter(); f.dateFormat = "HH:mm:ss"; let d = f.string(from: Date()) + " " + s; DispatchQueue.main.async { nk.append(d); if nk.count > 80 { nk.removeFirst() } } }

  static func khoiDong() {
    try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .default); may.actionAtItemEnd = .advance; may.allowsExternalPlayback = false
    if let s = try? String(contentsOf: Cau.tep("cai-dat"), encoding: .utf8), let e = Cau.doc(s)["eq"] as? Js { eq(e) }
    theo = [may.observe(\.currentItem) { _, _ in DispatchQueue.main.async(execute: doiMuc) }, may.observe(\.timeControlStatus) { _, _ in DispatchQueue.main.async { let p = may.timeControlStatus == .playing; ghi(p ? "đang phát" : may.timeControlStatus == .paused ? "ngừng" : "chờ dữ liệu"); bao(); man(); if p { hong = 0; daHet = false; sapKe(); if nhip == nil { nhip = Timer.scheduledTimer(withTimeInterval: 0.4, repeats: true) { _ in bao(); if may.timeControlStatus == .paused { nhip?.invalidate(); nhip = nil } } } } } }]
    let n = NotificationCenter.default
    n.addObserver(forName: .AVPlayerItemDidPlayToEndTime, object: nil, queue: .main) { x in guard let i = x.object as? AVPlayerItem, i === mucDang, mucSap == nil || !may.items().contains(mucSap!) else { return }; daHet = true; bao(); Cau.phat("a-het", [:] as Js); if !Cau.ui { nghe(); if hetBai { hetBai = false } else { doi(1, true) } } }
    n.addObserver(forName: .AVPlayerItemFailedToPlayToEndTime, object: nil, queue: .main) { x in if let i = x.object as? AVPlayerItem, i === mucDang { cuu((x.userInfo?[AVPlayerItemFailedToPlayToEndTimeErrorKey] as? Error)?.localizedDescription ?? "ngắt giữa chừng") } }
    n.addObserver(forName: AVAudioSession.interruptionNotification, object: nil, queue: .main) { x in let u = x.userInfo; if (u?[AVAudioSessionInterruptionTypeKey] as? UInt) == AVAudioSession.InterruptionType.ended.rawValue, let o = u?[AVAudioSessionInterruptionOptionKey] as? UInt, AVAudioSession.InterruptionOptions(rawValue: o).contains(.shouldResume), dang != nil { phatTiep() } }
    let c = MPRemoteCommandCenter.shared()
    c.playCommand.addTarget { _ in tiep(); return .success }; c.pauseCommand.addTarget { _ in may.pause(); return .success }; c.togglePlayPauseCommand.addTarget { _ in may.timeControlStatus == .paused ? tiep() : may.pause(); return .success }
    c.nextTrackCommand.addTarget { _ in ke(1); return .success }; c.previousTrackCommand.addTarget { _ in ke(-1); return .success }
    c.changePlaybackPositionCommand.addTarget { e in if let p = e as? MPChangePlaybackPositionCommandEvent { tua(p.positionTime) }; return .success }
  }
  /// Nút phát trên màn khóa, tai nghe, CarPlay: chưa nạp bài nào thì mở lại hàng đợi lần trước.
  static func tiep() { if dang != nil { phatTiep() } else { Cau.luong { var f = Xe.phien(); let q = f["q"] as? [Js] ?? [], i = f["i"] as? Int ?? 0; if !q.indices.contains(i) || Xe.thamSo(q[i]) == nil { guard let c = Xe.chon("") else { return }; f = c }; try? batDau(f) } } }
  static func ke(_ d: Int) { if Cau.ui { Cau.phat("a-lenh", d > 0 ? "next" : "prev") } else { doi(d, false) } }
  private static func phatTiep() { try? AVAudioSession.sharedInstance().setActive(true); if may.currentItem == nil || daHet { let p = dang; daHet = false; if let p = p { Cau.luong { try? nap(p, 0) } }; return }; may.play() }
  private static func giay(_ t: CMTime) -> Double { t.isNumeric ? t.seconds : 0 }
  private static func tt() -> Js { if let t = dangNap { return ["cur": t, "dur": 0, "on": true, "play": false] }; let i = may.currentItem, d = i.map { giay($0.duration) } ?? 0; return ["cur": daHet ? d : giay(may.currentTime()), "dur": d, "on": may.timeControlStatus != .paused && i != nil && !daHet, "play": may.timeControlStatus == .playing] }
  private static func bao() { Cau.phat("a-tt", tt()) }

  /// Dựng một bài từ tham số của giao diện; chạy ngoài luồng giao diện vì có thể phải giải mã hoặc hỏi máy chủ.
  private static func dung(_ p: Js, _ ep: Bool) throws -> AVPlayerItem {
    let u = p["url"] as? String ?? ""; var a: AVURLAsset, loc = true
    if u.hasPrefix("tv:") { let o = Cau.doc(String(u.dropFirst(3))); if o["radio"] as? Bool == true { guard let x = URL(string: o["url"] as? String ?? "") else { throw Loi("Địa chỉ kênh không hợp lệ.") }; a = AVURLAsset(url: x, options: ["AVURLAssetHTTPHeaderFieldsKey": ["User-Agent": Cau.UA]]); loc = false } else { let t = o["name"] as? String ?? "a", e = (t as NSString).pathExtension.lowercased(); if GiaiMa.NGOAI.contains(e) { throw Loi("iPhone không phát trực tuyến được định dạng \(e.uppercased()). Hãy tải về để nghe.") }; let n = NguonXa(o, e); a = AVURLAsset(url: URL(string: "tvxa://\(UInt32.random(in: 1...UInt32.max))/a.\(e)")!); a.resourceLoader.setDelegate(n, queue: NguonXa.hang); objc_setAssociatedObject(a, &NguonXa.khoa, n, .OBJC_ASSOCIATION_RETAIN) } }
    else { guard let f = Kho.duong(u) else { throw Loi("Không tìm thấy tệp.") }; a = AVURLAsset(url: try GiaiMa.duong(f, ep), options: [AVURLAssetPreferPreciseDurationAndTimingKey: true]) }
    var mix: AVMutableAudioMix?; if loc { let s = DispatchSemaphore(value: 0); a.loadValuesAsynchronously(forKeys: ["tracks", "duration", "playable"]) { s.signal() }; _ = s.wait(timeout: .now() + 40); var e: NSError?; if a.statusOfValue(forKey: "tracks", error: &e) == .failed, let e = e { throw e }; if let t = a.tracks(withMediaType: .audio).first { let v = AVMutableAudioMixInputParameters(track: t); v.audioTapProcessor = tv_tap(); mix = AVMutableAudioMix(); mix!.inputParameters = [v] } else { throw Loi("Không có âm thanh trong tệp.") } }
    let i = AVPlayerItem(asset: a); i.audioMix = mix; if !loc { let o = AVPlayerItemMetadataOutput(identifiers: nil); o.setDelegate(G, queue: .main); i.add(o) }; return i
  }
  /// Dựng rồi phát; máy không đọc được tệp trên máy thì đổi bằng FFmpeg và thử lại.
  private static func nap(_ p: Js, _ tu: Double, phat: Bool = true) throws {
    let u = p["url"] as? String ?? "", n = Cau.giaoDien { () -> Int in luot += 1; dangNap = tu; may.pause(); dang = p; sap = nil; daHet = false; icy = nil; return luot }; var i: AVPlayerItem
    do { i = try dung(p, ep.contains(u)) } catch { if u.hasPrefix("tv:") || ep.contains(u) { Cau.giaoDien { if luot == n { dangNap = nil } }; throw error }; ghi("đổi bằng FFmpeg: \(error.localizedDescription)"); Cau.giaoDien { _ = ep.insert(u) }; do { i = try dung(p, true) } catch { Cau.giaoDien { if luot == n { dangNap = nil } }; throw error } }
    Cau.giaoDien { guard luot == n else { return }; dangNap = nil; mucSap = nil; may.removeAllItems(); mucDang = i; canh(i); may.insert(i, after: nil); if tu > 0 { i.seek(to: CMTime(seconds: tu, preferredTimescale: 1000), toleranceBefore: .zero, toleranceAfter: .zero, completionHandler: nil) }; if phat { try? AVAudioSession.sharedInstance().setActive(true); may.play() }; man(); if let f = XE { XE = nil; Cau.phat("a-xe", f) } }
  }
  private static func canh(_ i: AVPlayerItem) { ttMuc = i.observe(\.status) { x, _ in if x.status == .failed { DispatchQueue.main.async { if x === mucDang { cuu(x.error?.localizedDescription ?? "không rõ") } } } else if x.status == .readyToPlay { DispatchQueue.main.async { bao(); man() } } } }
  private static func doiMuc() { guard let i = may.currentItem, i === mucSap, i !== mucDang else { return }; if !Cau.ui { nghe(); doiNen = true }; mucDang = i; mucSap = nil; dang = sap; sap = nil; icy = nil; canh(i); Cau.phat("a-sang", [:] as Js); man(); sapKe() }
  private static func cuu(_ ly: String) {
    guard let p = dang, let u = p["url"] as? String else { return }; ghi("không phát được: " + ly); let n = luot; if u.hasPrefix("tv:") || ep.contains(u) { baoLoi(ly); return }; ep.insert(u); Cau.luong { do { if Cau.giaoDien({ luot == n }) { try nap(p, 0) } } catch { DispatchQueue.main.async { baoLoi(error.localizedDescription) } } }
  }
  private static func baoLoi(_ m: String) { may.pause(); Cau.phat("a-loi", ["m": m]); if !Cau.ui { hong += 1; if hong <= 3 { DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) { doi(1, false) } } } }
  private static func tua(_ s: Double) { if daHet { let p = dang; daHet = false; if let p = p { Cau.luong { try? nap(p, s) } }; return }; may.seek(to: CMTime(seconds: s, preferredTimescale: 1000), toleranceBefore: .zero, toleranceAfter: .zero) { _ in bao(); man() } }
  private static func eq(_ p: Js) { let g = (p["g"] as? [NSNumber] ?? []).map(\.doubleValue); if g.count == 10 { tv_eq(p["on"] as? Bool == true ? 1 : 0, (p["pre"] as? NSNumber)?.doubleValue ?? 0, g) } }

  static func lenh(_ l: String, _ p: Js) throws -> Any? {
    switch l {
    case "phat": Cau.giaoDien { hetBai = false; XE = nil; doiNen = false }; try nap(p, (p["tu"] as? NSNumber)?.doubleValue ?? 0)
    case "sapPhat": let n = Cau.giaoDien { () -> Int in if let m = mucSap { may.remove(m) }; mucSap = nil; sap = nil; return luot }; if let u = p["url"] as? String { let i = try dung(p, ep.contains(u)); Cau.giaoDien { if luot == n && mucSap == nil && may.items().count == 1 { sap = p; mucSap = i; may.insert(i, after: nil) } } }
    case "dung": Cau.giaoDien { if dangNap != nil { luot += 1; dangNap = nil }; may.pause() }
    case "tiep": Cau.giaoDien { if dang != nil { phatTiep() } }; Thread.sleep(forTimeInterval: 0.05)
    case "tua": let s = (p["s"] as? NSNumber)?.doubleValue ?? 0; Cau.giaoDien { tua(s) }
    case "am": let v = (p["v"] as? NSNumber)?.floatValue ?? 1; Cau.giaoDien { may.volume = v }
    case "eq": eq(p)
    default: break }
    return Cau.giaoDien { () -> Js in var o = tt(); if let d = dang { o["ma"] = d["ma"] }; return o }
  }
  /// Hẹn giờ tắt do phần gốc giữ, vì đồng hồ của giao diện ngủ theo màn hình.
  static func hen(_ phut: Double, _ het: Bool) { DispatchQueue.main.async { henGio?.invalidate(); henGio = nil; hetBai = het; if phut > 0 { henGio = Timer.scheduledTimer(withTimeInterval: phut * 60 + 1, repeats: false) { _ in var k: Float = 20; Timer.scheduledTimer(withTimeInterval: 0.4, repeats: true) { t in k -= 1; may.volume = k / 20; if k <= 0 { t.invalidate(); may.pause(); may.volume = 1 } } } } } }

  /* ---- Khi giao diện không ở trước mắt ---- */
  private static func nghe() { if let m = dang?["ma"] as? String { Cau.luong { Xe.daNghe(m) } } }
  static func xuongNen() { if !Cau.truoc && may.timeControlStatus != .paused { sapKe() } }
  /// Mở lại ứng dụng: nếu hàng đợi đã đi tiếp ở nền thì giao diện nhận lại.
  static func raTruoc() { DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { if doiNen && Cau.sanSang { doiNen = false; let m = dang?["ma"] as? String ?? ""; Cau.luong { var f = Xe.phien(); let i = Xe.viTri(f, m); if i >= 0 { f["i"] = i; Cau.phat("a-xe", f) }; DispatchQueue.main.async(execute: bao) } } else { bao() } } }
  private static func sapKe() {
    if Cau.ui || hetBai { return }; guard let d = dang, let m = d["ma"] as? String else { return }; let n = luot, them = may.items().count == 1
    Cau.luong { var f = Xe.phien(); let i = Xe.viTri(f, m); guard i >= 0 else { return }; if i != f["i"] as? Int ?? 0 || (f["s"] as? NSNumber)?.doubleValue ?? 0 > 0 { f["i"] = i; f["s"] = 0; Xe.ghiPhien(f) }; let k = Xe.ke(f, i, 1, true); guard k >= 0, them, let q = f["q"] as? [Js], let p = Xe.thamSo(q[k]), let u = p["url"] as? String, !u.hasPrefix("tv:"), let x = try? dung(p, ep.contains(u)) else { return }; Cau.giaoDien { if luot == n && mucSap == nil && may.items().count == 1 && !Cau.ui && dang?["ma"] as? String == m { sap = p; mucSap = x; may.insert(x, after: nil) } } }
  }
  private static func doi(_ d: Int, _ tuDong: Bool) { if d < 0 && giay(may.currentTime()) > 4 { tua(0); return }; guard let m = dang?["ma"] as? String else { return }; Cau.luong { var f = Xe.phien(); let i = Xe.viTri(f, m), k = i < 0 ? -1 : Xe.ke(f, i, d, tuDong); if k < 0 { DispatchQueue.main.async { if d < 0 { tua(0) } else if !tuDong { may.pause() } }; return }; f["i"] = k; f["s"] = 0; do { try batDau(f) } catch { DispatchQueue.main.async { baoLoi(error.localizedDescription) } } } }
  /// Phát hàng đợi mới do CarPlay hoặc nút tai nghe chọn.
  static func batDau(_ f: Js) throws { guard let q = f["q"] as? [Js], let i = f["i"] as? Int, q.indices.contains(i), let p = Xe.thamSo(q[i]) else { throw Loi("Mở Trong Veo trên điện thoại để nghe bài này.") }; let u = Cau.giaoDien { () -> Bool in hetBai = false; may.volume = 1; let u = Cau.ui; XE = u ? f : nil; if !u { doiNen = true }; return u }; if !u { Xe.ghiPhien(f) }; try nap(p, (f["s"] as? NSNumber)?.doubleValue ?? 0) }

  /// Thông tin trên màn khóa, Dynamic Island và màn hình xe.
  private static var maBia = "", anhBia: MPMediaItemArtwork?
  private static func man() {
    guard let d = dang else { MPNowPlayingInfoCenter.default().nowPlayingInfo = nil; return }; let live = (d["url"] as? String ?? "").contains("\"radio\":true"), m = d["ma"] as? String ?? ""; var o: [String: Any] = [MPMediaItemPropertyTitle: d["title"] ?? "", MPMediaItemPropertyArtist: icy ?? d["artist"] ?? "", MPMediaItemPropertyAlbumTitle: d["album"] ?? "", MPNowPlayingInfoPropertyElapsedPlaybackTime: giay(may.currentTime()), MPNowPlayingInfoPropertyPlaybackRate: may.timeControlStatus == .playing ? 1.0 : 0.0, MPNowPlayingInfoPropertyIsLiveStream: live]
    if let i = may.currentItem, giay(i.duration) > 0 { o[MPMediaItemPropertyPlaybackDuration] = giay(i.duration) }; if m == maBia, let a = anhBia { o[MPMediaItemPropertyArtwork] = a } else if m != maBia { maBia = m; anhBia = nil; Cau.luong { if let b = Kho.bia(m), let g = UIImage(data: b) { DispatchQueue.main.async { if maBia == m { anhBia = MPMediaItemArtwork(boundsSize: g.size) { _ in g }; man() } } } } }
    MPNowPlayingInfoCenter.default().nowPlayingInfo = o; MPRemoteCommandCenter.shared().changePlaybackPositionCommand.isEnabled = !live
  }
  static func doTieng(_ pcm: Bool) -> Js { var a = [Int16](repeating: 0, count: 200000), hz: Int32 = 0, tong: Int64 = 0; let n = Int(tv_mau(&a, 200000, &hz, &tong)); var t = 0.0, nhay = 0; for i in 0..<n { t += Double(a[i]) * Double(a[i]); if i > 0 && abs(Int(a[i]) - Int(a[i - 1])) > 20000 { nhay += 1 } }; var o: Js = ["hz": Int(hz), "muc": n == 0 ? 0 : Int((t / Double(n)).squareRoot().rounded()), "nhay": nhay, "mau": n, "tong": Int(tong)]; if pcm { o["pcm"] = a[0..<n].withUnsafeBytes { Data($0) }.base64EncodedString() }; return o }
  static func chanDoan() -> String { let o = doTieng(false); return Cau.giaoDien { "\(UIDevice.current.model), iOS \(UIDevice.current.systemVersion), bản \(Cau.ban), âm lượng app \(may.volume)\ntiếng sau giải mã: \(o["hz"]!) Hz, mức \(o["muc"]!), bước nhảy \(o["nhay"]!)/\(o["mau"]!)\n" + nk.joined(separator: "\n") } }
}

/// Đưa dữ liệu từ xa (Drive, MEGA, NAS, Telegram, bài trong .zip) cho AVPlayer theo từng đoạn.
final class NguonXa: NSObject, AVAssetResourceLoaderDelegate {
  static var khoa: UInt8 = 0; static let hang = DispatchQueue(label: "nguon-xa"); private let o: Js, e: String; private var co: Int64 = -1
  init(_ o: Js, _ e: String) { self.o = o; self.e = e }
  private func dai() throws -> Int64 { if co >= 0 { return co }; if let z = o["z"] as? Js { co = NgheXa.so(z["u"]); return co }; if o["tg"] != nil || o["crypt"] != nil || o["xa"] as? Bool == true { co = NgheXa.so(o["size"]); if co > 0 { return co } }; let d = Mang.toi.goi(try Mang.yc(o["url"] as? String ?? "", o["headers"] as? Js, ["Range": "bytes=0-0"])); defer { d.huy() }; let r = try d.mo(); guard r.statusCode == 206, let c = r.value(forHTTPHeaderField: "Content-Range"), let n = Int64(c.split(separator: "/").last ?? "") else { throw Loi(r.statusCode / 100 == 2 ? "Máy chủ này không cho nghe trực tiếp. Hãy tải về để nghe." : "Máy chủ trả lỗi \(r.statusCode).") }; co = n; return n }
  func resourceLoader(_ l: AVAssetResourceLoader, shouldWaitForLoadingOfRequestedResource r: AVAssetResourceLoadingRequest) -> Bool {
    Cau.luong { do { let n = try self.dai(); if let c = r.contentInformationRequest { c.contentLength = n; c.isByteRangeAccessSupported = true; c.contentType = ["flac": "org.xiph.flac", "mp3": "public.mp3", "m4a": "com.apple.m4a-audio", "m4b": "com.apple.m4a-audio", "alac": "com.apple.m4a-audio", "mp4": "public.mpeg-4", "wav": "com.microsoft.waveform-audio", "aac": "public.aac-audio", "aif": "public.aiff-audio", "aiff": "public.aiff-audio"][self.e] ?? "public.audio" }
        if let d = r.dataRequest { let a = d.requestedOffset, b = d.requestsAllDataToEndOfResource ? n : min(n, a + Int64(d.requestedLength)); if b > a { try NgheXa.doc(self.o, a, b - a) { x in if r.isCancelled { return false }; d.respond(with: x); return true } } }; if !r.isCancelled { r.finishLoading() } } catch { Phat.ghi("nguồn xa: \(error.localizedDescription)"); if !r.isCancelled { r.finishLoading(with: NSError(domain: "TrongVeo", code: 1, userInfo: [NSLocalizedDescriptionKey: error.localizedDescription])) } } }; return true
  }
}
