import AVFoundation
import UIKit
import ImageIO

/// Thư viện nhạc: thư mục Documents của ứng dụng (mục "Trong Veo" trong app Tệp). Đường dẫn luôn tính từ đó, vì iOS đổi chỗ thư mục mỗi lần cập nhật app.
enum Kho {
  static let goc = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].standardizedFileURL.resolvingSymlinksInPath(), tam = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0], fm = FileManager.default
  static let NHAC: Set<String> = ["flac", "wav", "m4a", "m4b", "alac", "aac", "mp3", "opus", "ogg", "oga", "wma", "aif", "aiff", "ape", "wv", "dsf", "dff", "tta", "tak", "caf"], ANH: Set<String> = ["jpg", "jpeg", "png", "webp"]
  static func phu(_ t: String) -> URL { let u = Cau.nha.appendingPathComponent(t); try? fm.createDirectory(at: u, withIntermediateDirectories: true); return u }
  static func ma(_ s: String) -> String { var h = [UInt8](repeating: 0, count: 20); let d = Array(s.precomposedStringWithCanonicalMapping.utf8); CC_SHA1(d, CC_LONG(d.count), &h); return String(h.map { String(format: "%02x", $0) }.joined().prefix(20)) }
  static func co(_ u: URL) -> Int64 { Int64((try? u.resourceValues(forKeys: [.fileSizeKey]))?.fileSize ?? 0) }
  static func rel(_ u: URL) -> String { let a = u.standardizedFileURL.resolvingSymlinksInPath().path; return a.hasPrefix(goc.path + "/") ? String(a.dropFirst(goc.path.count + 1)) : a }
  static func sach(_ s: String) -> String { var t = String(s.precomposedStringWithCanonicalMapping.map { "<>:\"/\\|?*".contains($0) || $0.asciiValue.map { $0 < 32 } == true ? "_" : $0 }); while t.hasSuffix(".") || t.hasSuffix(" ") { t.removeLast() }; while t.hasPrefix(".") { t.removeFirst() }; if t.count > 110 { t = String(t.prefix(90)) + String(t.suffix(20)) }; return t.isEmpty ? "khong-ten" : t }

  private final class The { var the: [String: String] = [:], bia: Data? }
  /// Thẻ và thông số của tệp, đọc bằng FFmpeg nên đồng nhất cho mọi định dạng.
  static func doc(_ u: URL, bia: Bool = false) -> (the: [String: String], bia: Data?)? { let t = The(); let r = tv_doc(u.path, bia ? 1 : 0, Unmanaged.passUnretained(t).toOpaque()) { c, k, v, n in let t = Unmanaged<The>.fromOpaque(c!).takeUnretainedValue(), k = String(cString: k!).lowercased(), d = Data(bytes: v!, count: Int(n)); if k == "#bia" { t.bia = d } else if t.the[k] == nil { t.the[k] = String(decoding: d, as: UTF8.self) } }; return r < 0 ? nil : (t.the, t.bia) }

  private static let khoa = NSLock(); private static var duongDan: [String: String] = [:]
  static func duong(_ k: String) -> URL? { khoa.lock(); let c = duongDan[k]; khoa.unlock(); if let c = c { return goc.appendingPathComponent(c) }; liet(); khoa.lock(); defer { khoa.unlock() }; return duongDan[k].map { goc.appendingPathComponent($0) } }
  @discardableResult private static func liet() -> [(String, URL)] { var r: [(String, URL)] = [], m: [String: String] = [:]; let e = fm.enumerator(at: goc, includingPropertiesForKeys: [.fileSizeKey, .contentModificationDateKey, .creationDateKey, .isRegularFileKey], options: [.skipsHiddenFiles, .skipsPackageDescendants]); while let u = e?.nextObject() as? URL { if NHAC.contains(u.pathExtension.lowercased()) { let p = rel(u), k = ma(p); r.append((k, u)); m[k] = p } }; khoa.lock(); duongDan = m; khoa.unlock(); return r }
  static func quet() -> [Js] {
    let cf = Cau.nha.appendingPathComponent("thong-so.json"); let cu = (try? Data(contentsOf: cf)).flatMap { try? JSONSerialization.jsonObject(with: $0) as? Js } ?? [:]; var moi: Js = [:], ra: [Js] = []; let l = liet(); var dem = 0
    for (k, u) in l { autoreleasepool {
      let v = try? u.resourceValues(forKeys: [.fileSizeKey, .contentModificationDateKey, .creationDateKey]), z = Int64(v?.fileSize ?? 0), dau = "1/\(z)/\(Int(v?.contentModificationDate?.timeIntervalSince1970 ?? 0))"; if var t = cu[k] as? Js, t["dau"] as? String == dau { t["path"] = rel(u); moi[k] = t; ra.append(t); return }
      let d = doc(u), T = d?.the ?? [:], x = { (n: [String]) -> String in for a in n { if let s = T[a], !s.isEmpty { return s } }; return "" }, e = u.pathExtension.lowercased(), c = T["#ma"] ?? "", dai = Double(T["#dai"] ?? "") ?? 0, sr = Int(Double(T["#sr"] ?? "") ?? 0)
      let f = c.hasPrefix("dsd") ? "DSD" : c.hasPrefix("pcm") ? (e.hasPrefix("aif") ? "AIFF" : "WAV") : ["flac": "FLAC", "alac": "ALAC", "wavpack": "WavPack", "ape": "APE", "tta": "TTA", "tak": "TAK", "mp3": "MP3", "aac": "AAC", "opus": "Opus", "vorbis": "OGG", "eac3": "Dolby", "ac3": "Dolby"][c] ?? (c.hasPrefix("wma") ? "WMA" : e.uppercased()), ll = ["FLAC", "WAV", "ALAC", "WavPack", "APE", "AIFF", "DSD", "TTA", "TAK"].contains(f), ten = u.deletingPathExtension().lastPathComponent
      let so = { (n: [String]) -> Int in Int(x(n).prefix { $0.isNumber }) ?? 0 }, cha = u.deletingLastPathComponent().standardizedFileURL.path == goc.path ? "" : u.deletingLastPathComponent().lastPathComponent
      var t: Js = ["id": k, "path": rel(u), "title": x(["title"]).isEmpty ? ten.replacingOccurrences(of: "^\\d{1,3}[\\s.\\-_]+", with: "", options: .regularExpression) : x(["title"]), "artist": x(["artist"]).replacingOccurrences(of: ";", with: "; ").replacingOccurrences(of: ";  ", with: "; "), "album": x(["album"]).isEmpty ? cha : x(["album"]), "albumArtist": x(["album_artist", "albumartist"]), "genre": x(["genre"])]
      t.merge(["dur": dai, "size": z, "trackNo": so(["track", "tracknumber"]), "disc": so(["disc", "discnumber"]), "year": Int(x(["date", "year", "originaldate"]).prefix(4)) ?? 0, "added": Int((v?.creationDate ?? Date()).timeIntervalSince1970 * 1000), "ext": e, "fmt": f, "lossless": ll, "sr": sr, "bits": ll ? Int(Double(T["#bits"] ?? "") ?? 0) : 0, "br": dai > 0 ? Int(Double(z) * 8 / dai / 1000) : 0, "cover": k, "dau": dau] as Js) { $1 }; moi[k] = t; ra.append(t); dem += 1; if dem % 40 == 0 { Cau.phat("scan", ["n": ra.count, "t": l.count]) }
    } }
    if let d = try? JSONSerialization.data(withJSONObject: moi) { try? d.write(to: cf, options: .atomic) }; return ra
  }
  static func bia(_ k: String) -> Data? {
    guard k.range(of: "^[0-9a-f]{20}$", options: .regularExpression) != nil else { return nil }; let d = tam.appendingPathComponent("bia"), f = d.appendingPathComponent(k); if let b = try? Data(contentsOf: f) { return b.isEmpty ? nil : b }; guard let u = duong(k) else { return nil }; var b = try? Data(contentsOf: phu("bia-rieng").appendingPathComponent(k))
    if b == nil { b = doc(u, bia: true)?.bia }; if b == nil { let c = u.deletingLastPathComponent(); b = try? Data(contentsOf: phu("bia-album").appendingPathComponent(ma(rel(c)))); if b == nil && c.path != goc.path { let a = ((try? fm.contentsOfDirectory(at: c, includingPropertiesForKeys: nil)) ?? []).filter { ANH.contains($0.pathExtension.lowercased()) }; if let x = a.first(where: { $0.lastPathComponent.range(of: "^(cover|folder|front|album|bia)", options: [.regularExpression, .caseInsensitive]) != nil }) ?? a.first { b = try? Data(contentsOf: x) } } }
    if let g = b { b = nil; if let s = CGImageSourceCreateWithData(g as CFData, nil), let i = CGImageSourceCreateThumbnailAtIndex(s, 0, [kCGImageSourceCreateThumbnailFromImageAlways: true, kCGImageSourceThumbnailMaxPixelSize: 700, kCGImageSourceCreateThumbnailWithTransform: true] as CFDictionary) { b = UIImage(cgImage: i).jpegData(compressionQuality: 0.86) } }
    try? fm.createDirectory(at: d, withIntermediateDirectories: true); try? (b ?? Data()).write(to: f, options: .atomic); return b
  }
  static func ghiBia(_ k: String, _ b: String?) throws { guard k.range(of: "^[0-9a-f]{20}$", options: .regularExpression) != nil else { throw Loi("Mã bài sai.") }; let f = phu("bia-rieng").appendingPathComponent(k); if let b = b, let d = Data(base64Encoded: b) { try d.write(to: f) } else { try? fm.removeItem(at: f) }; try? fm.removeItem(at: tam.appendingPathComponent("bia/" + k)) }
  /// Chuyển vào "Đã xóa gần đây" của app Tệp; trả về các đường dẫn đã xóa được.
  static func xoa(_ l: [String]) -> [String] { l.filter { p in guard !p.contains("..") else { return false }; let u = goc.appendingPathComponent(p); do { try fm.trashItem(at: u, resultingItemURL: nil) } catch { try? fm.removeItem(at: u) }; return !fm.fileExists(atPath: u.path) } }
  static func loi(_ p: String) -> String? { let u = goc.appendingPathComponent(p); for f in [phu("loi").appendingPathComponent(ma(p) + ".lrc"), u.deletingPathExtension().appendingPathExtension("lrc")] { if let s = try? String(contentsOf: f, encoding: .utf8) { return s } }; let t = doc(u)?.the ?? [:]; return t.first { ($0.key.hasPrefix("lyrics") || $0.key == "unsyncedlyrics") && !$0.value.isEmpty }?.value }

  static func trong(_ d: URL, _ ten: String) -> URL { var x = d.appendingPathComponent(ten), i = 2; let e = x.pathExtension, t = x.deletingPathExtension().lastPathComponent; while fm.fileExists(atPath: x.path) { x = d.appendingPathComponent("\(t) (\(i))" + (e.isEmpty ? "" : "." + e)); i += 1 }; return x }
  /// Đưa nhạc từ thư mục tạm vào thư viện, giữ thư mục con; kèm lời .lrc và ảnh bìa.
  static func nhapKho(_ nguon: URL, _ album: String, chep: Bool = false) throws -> Int {
    var laDir: ObjCBool = false; fm.fileExists(atPath: nguon.path, isDirectory: &laDir); var l: [URL] = []; if laDir.boolValue { let e = fm.enumerator(at: nguon, includingPropertiesForKeys: nil, options: .skipsHiddenFiles); while let u = e?.nextObject() as? URL { l.append(u) } } else { l = [nguon] }
    let nha = album.isEmpty ? goc : goc.appendingPathComponent(sach(album)), dai = nguon.standardizedFileURL.resolvingSymlinksInPath().path.count; var n = 0, thu: [URL: URL] = [:]
    for f in l where NHAC.contains(f.pathExtension.lowercased()) { let c = f.deletingLastPathComponent(), r = laDir.boolValue ? String(c.standardizedFileURL.resolvingSymlinksInPath().path.dropFirst(dai)) : "", d = r.isEmpty ? nha : nha.appendingPathComponent(r); try fm.createDirectory(at: d, withIntermediateDirectories: true); let x = trong(d, sach(f.lastPathComponent)); if chep { try fm.copyItem(at: f, to: x) } else { try fm.moveItem(at: f, to: x) }; n += 1; thu[c] = d; let q = f.deletingPathExtension().appendingPathExtension("lrc"); if fm.fileExists(atPath: q.path) { try? fm.copyItem(at: q, to: x.deletingPathExtension().appendingPathExtension("lrc")) } }
    for (a, d) in thu where laDir.boolValue && d.path != goc.path { for c in [a, a.deletingLastPathComponent()] where c.path.count >= nguon.path.count { let i = ((try? fm.contentsOfDirectory(at: c, includingPropertiesForKeys: nil)) ?? []).filter { ANH.contains($0.pathExtension.lowercased()) }; if let x = i.first(where: { $0.lastPathComponent.range(of: "^(cover|folder|front|album|bia)", options: [.regularExpression, .caseInsensitive]) != nil }) ?? i.first { try? fm.copyItem(at: x, to: phu("bia-album").appendingPathComponent(ma(rel(d)))); break } } }
    return n
  }
  static func muon<T>(_ u: URL, _ f: () throws -> T) rethrows -> T { let a = u.startAccessingSecurityScopedResource(); defer { if a { u.stopAccessingSecurityScopedResource() } }; return try f() }
  /// Tệp hoặc thư mục người dùng chọn từ app Tệp: chép vào thư viện; tệp nén thì giải nén như khi tải về.
  static func nhapNgoai(_ l: [URL]) { for u in l { muon(u) { var d: ObjCBool = false; fm.fileExists(atPath: u.path, isDirectory: &d); if d.boolValue { _ = try? nhapKho(u, u.lastPathComponent, chep: true) } else if NHAC.contains(u.pathExtension.lowercased()) { _ = try? nhapKho(u, "", chep: true) } else { Tai.nhapTep(u) }; if u.path.hasPrefix(goc.appendingPathComponent("Inbox").path) { try? fm.removeItem(at: u) } } } }
}

/// Định dạng iOS không tự phát được thì đổi sang FLAC tạm bằng FFmpeg, không mất dữ liệu (trừ DSD phải đổi sang PCM).
enum GiaiMa {
  private static let k = NSLock(); static let NGOAI: Set<String> = ["ogg", "oga", "opus", "wv", "ape", "dsf", "dff", "tta", "tak", "wma"]
  static func duong(_ u: URL, _ ep: Bool) throws -> URL {
    if !ep && !NGOAI.contains(u.pathExtension.lowercased()) { return u }; k.lock(); defer { k.unlock() }; let d = Kho.tam.appendingPathComponent("giai-ma"), v = try? u.resourceValues(forKeys: [.contentModificationDateKey]); try? Kho.fm.createDirectory(at: d, withIntermediateDirectories: true)
    let f = d.appendingPathComponent(Kho.ma(Kho.rel(u) + "\(v?.contentModificationDate?.timeIntervalSince1970 ?? 0)") + ".flac"); if Kho.fm.fileExists(atPath: f.path) { try? Kho.fm.setAttributes([.modificationDate: Date()], ofItemAtPath: f.path); return f }
    let a = ((try? Kho.fm.contentsOfDirectory(at: d, includingPropertiesForKeys: [.contentModificationDateKey])) ?? []).sorted { ((try? $0.resourceValues(forKeys: [.contentModificationDateKey]))?.contentModificationDate ?? .distantPast) < ((try? $1.resourceValues(forKeys: [.contentModificationDateKey]))?.contentModificationDate ?? .distantPast) }; for x in a.dropLast(11) { try? Kho.fm.removeItem(at: x) }
    let t = f.appendingPathExtension("tam"), r = tv_doi(u.path, t.path); Phat.ghi("FFmpeg đổi \(u.pathExtension): mã \(r)"); if r != 0 { try? Kho.fm.removeItem(at: t); throw Loi("Không giải mã được tệp này: tệp hỏng hoặc định dạng lạ.") }; try Kho.fm.moveItem(at: t, to: f); return f
  }
}
