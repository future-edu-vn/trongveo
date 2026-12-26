import UIKit

/// Tải đa luồng, tạm dừng, tải tiếp, giải nén, nhập kho. Cùng cách làm với bản Android (Tai.java).
enum Tai {
  final class Viec { var j: Js, segs: [(a: Int64, b: Int64, p: Int64)] = []; init(_ j: Js) { self.j = j; segs = (j["segs"] as? [[NSNumber]] ?? []).map { ($0[0].int64Value, $0[1].int64Value, $0[2].int64Value) } }; var id: String { j["id"] as? String ?? "" }; var tt: String { j["status"] as? String ?? "" }; var ten: String { j["name"] as? String ?? "" }; var sub: String { j["sub"] as? String ?? "" } }
  final class Luot { var huy = false, da: Int64 = 0, loi: Error?, goi: [ObjectIdentifier: Dong] = [:]; let k = NSLock(); func dung() { k.lock(); huy = true; let g = Array(goi.values); k.unlock(); g.forEach { $0.huy() } }; func ngat() { k.lock(); let g = Array(goi.values); k.unlock(); g.forEach { $0.huy() } } }
  private static let K = NSRecursiveLock(); private static var ds: [Viec] = [], chay: [String: Luot] = [:], luong = 8, song = 2, tuGiai = true, matKhau: [String] = [], cu = ""
  private static func giu<T>(_ f: () throws -> T) rethrows -> T { K.lock(); defer { K.unlock() }; return try f() }
  private static var tep: URL { Cau.nha.appendingPathComponent("tai-ve.json") }; static func tam(_ id: String) -> URL { let u = Kho.phu("tam").appendingPathComponent(id); return u }
  static var dangChay: Bool { giu { !chay.isEmpty } }
  static func khoiDong() { if let d = try? Data(contentsOf: tep), let a = try? JSONSerialization.jsonObject(with: d) as? [Js] { giu { ds = a.map { x in let v = Viec(x); if ["active", "extract"].contains(v.tt) { v.j["status"] = "paused" }; return v } } }; Cau.luong { while true { Thread.sleep(forTimeInterval: 3); luu() } } }
  private static func luu() { let s = giu { Cau.json(ds.map { v -> Js in var j = v.j; j["segs"] = v.segs.map { [$0.a, $0.b, $0.p] }; return j }) }; if s != cu { cu = s; try? Data(s.utf8).write(to: tep, options: .atomic) } }
  private static func nhin(_ v: Viec) -> Js { giu { var j = v.j; j["file"] = nil; j["segs"] = nil; j["threads"] = v.segs.count; return j } }
  private static func bao(_ v: Viec) { Cau.phat("job", nhin(v)) }
  private static func dat(_ v: Viec, _ k: String, _ x: Any?) { giu { v.j[k] = x } }
  static func xem() -> [Js] { giu { ds.map(nhin) } }
  static func raTruoc() { for v in giu({ ds }) { bao(v) } }
  static func cai(_ p: Js) { giu { luong = max(1, min(32, p["threads"] as? Int ?? 8)); song = max(1, min(6, p["parallel"] as? Int ?? 2)); tuGiai = p["autoExtract"] as? Bool ?? true; matKhau = p["passwords"] as? [String] ?? [] }; bom() }
  static func them(_ p: Js) -> [String] { var ids: [String] = []; for f in p["files"] as? [Js] ?? [] { let v = Viec(["id": UUID().uuidString.lowercased(), "file": f, "name": (f["name"] as? String).map(Kho.sach) ?? NSNull(), "size": NgheXa.so(f["size"]), "done": 0, "speed": 0, "status": "queued", "added": Int(Date().timeIntervalSince1970 * 1000), "sub": p["sub"] as? String ?? ""]); if let b = p["bia"] { v.j["bia"] = b }; giu { ds.append(v) }; ids.append(v.id); bao(v) }; bom(); return ids }
  /// Tệp nén chọn từ app Tệp.
  static func nhapTep(_ u: URL) { let v = Viec(["id": UUID().uuidString.lowercased(), "file": [:] as Js, "name": Kho.sach(u.lastPathComponent), "size": Kho.co(u), "done": Kho.co(u), "speed": 0, "status": "extract", "added": Int(Date().timeIntervalSince1970 * 1000), "sub": ""]), d = tam(v.id).appendingPathComponent("x"), y = d.appendingPathComponent(v.ten); do { try Kho.fm.createDirectory(at: d, withIntermediateDirectories: true); try Kho.fm.copyItem(at: u, to: y); v.j["path"] = tuong(y); giu { ds.append(v) }; bao(v); try nhap(v, y, "") } catch { dat(v, "status", "error"); dat(v, "error", error.localizedDescription) }; bao(v) }
  private static func tuong(_ u: URL) -> String { String(u.path.dropFirst(Cau.nha.path.count + 1)) }; private static func that(_ v: Viec) -> URL? { (v.j["path"] as? String).map { Cau.nha.appendingPathComponent($0) } }
  static func lenh(_ p: Js) throws -> Any? {
    let op = p["op"] as? String ?? "", id = p["id"] as? String ?? ""; if op == "clear" { giu { ds.removeAll { v in let b = v.tt == "done" && v.j["needPw"] as? Bool != true; if b { try? Kho.fm.removeItem(at: tam(v.id)) }; return b } }; return xem() }
    guard let v = giu({ ds.first { $0.id == id } }) else { return nil }
    switch op { case "pause": dung(v); case "resume": if ["paused", "error"].contains(v.tt) { dat(v, "status", "queued"); dat(v, "error", nil); bao(v); bom() }
    case "remove": dung(v); giu { ds.removeAll { $0.id == id } }; Thread.sleep(forTimeInterval: 0.2); try? Kho.fm.removeItem(at: tam(id)); Cau.phat("job-gone", id)
    case "unpack": try giai(v, p["arg"] as? String ?? ""); default: break }; return nil
  }
  private static func dung(_ v: Viec) { if ["active", "queued"].contains(v.tt) { dat(v, "status", "paused"); dat(v, "speed", 0) }; giu { chay[v.id] }?.dung(); bao(v) }
  private static func bom() { giu { while chay.count < song, let v = ds.first(where: { $0.tt == "queued" && chay[$0.id] == nil }) { let l = Luot(); chay[v.id] = l; v.j["status"] = "active"; Cau.luong { lam(v, l) } } } }
  private static func lam(_ v: Viec, _ l: Luot) {
    var nen = UIBackgroundTaskIdentifier.invalid; Cau.giaoDien { nen = UIApplication.shared.beginBackgroundTask { UIApplication.shared.endBackgroundTask(nen) } }
    do { bao(v); let f = try tai(v, l); if let f = f, !l.huy { dat(v, "status", "extract"); dat(v, "speed", 0); bao(v); try nhap(v, f, "") } } catch { if !l.huy { dat(v, "status", "error"); dat(v, "speed", 0); let e = error as NSError; dat(v, "error", e.domain == NSCocoaErrorDomain && e.code == NSFileWriteOutOfSpaceError ? "Máy đã đầy bộ nhớ." : error.localizedDescription) } }
    giu { chay[v.id] = nil }; bao(v); luu(); bom(); DispatchQueue.main.async { UIApplication.shared.endBackgroundTask(nen) }
  }
  private static func goi(_ r: URLRequest, _ l: Luot) -> Dong { let d = Mang.toi.goi(r); l.k.lock(); l.goi[ObjectIdentifier(d)] = d; let h = l.huy; l.k.unlock(); if h { d.huy() }; return d }
  private static func thoi(_ d: Dong, _ l: Luot) { d.huy(); l.k.lock(); l.goi[ObjectIdentifier(d)] = nil; l.k.unlock() }
  private static func link(_ f: Js) throws -> String { f["mega"] != nil || f["page"] != nil ? try Cau.hoi("freshUrl", f, 60) : f["url"] as? String ?? "" }
  private static let NGUYEN = ["Accept-Encoding": "identity"]

  private static func tai(_ v: Viec, _ l: Luot) throws -> URL? {
    let f = v.j["file"] as? Js ?? [:], tg = f["tg"] != nil, mega = f["mega"] != nil, h = f["headers"] as? Js; var url = tg ? "" : try link(f), size = NgheXa.so(f["size"]), ch = tg || mega, ten: String?, etag = ""
    if !ch { let d = goi(try Mang.yc(url, h, ["Range": "bytes=0-0", "Accept-Encoding": "identity"]), l); defer { thoi(d, l) }; let r = try d.mo(), ct = r.value(forHTTPHeaderField: "Content-Type") ?? "", cd = r.value(forHTTPHeaderField: "Content-Disposition")
      if ct.hasPrefix("text/html") && cd == nil { let b = String(decoding: try d.het(4 << 20), as: UTF8.self); if r.url?.host?.contains("google") == true { throw Loi(b.range(of: "quota|too many users|vượt quá", options: [.regularExpression, .caseInsensitive]) != nil ? "Tệp Google Drive đã hết lượt tải trong ngày. Hãy thử lại sau 24 giờ." : "Google Drive không cho tải: tệp chưa được chia sẻ công khai hoặc đã bị gỡ.") }; throw Loi("Link này mở ra một trang web, không phải tệp.") }
      guard r.statusCode / 100 == 2 else { throw Loi(r.statusCode == 404 ? "Link không còn tồn tại (404)." : "Máy chủ trả lỗi \(r.statusCode).") }; if r.statusCode == 206, let c = r.value(forHTTPHeaderField: "Content-Range"), let n = Int64(c.split(separator: "/").last ?? "") { size = n; ch = true } else { size = max(0, r.expectedContentLength) }; ten = tenTu(cd, r.url!); etag = r.value(forHTTPHeaderField: "ETag") ?? ""; url = r.url!.absoluteString }
    if v.j["name"] as? String == nil { dat(v, "name", Kho.sach(ten ?? "tep-tai-ve")) }; let d = tam(v.id); try Kho.fm.createDirectory(at: d, withIntermediateDirectories: true); let ra = d.appendingPathComponent("tep.dangtai")
    if v.segs.isEmpty || !Kho.fm.fileExists(atPath: ra.path) || !ch || size != NgheXa.so(v.j["size"]) || etag != v.j["etag"] as? String ?? "" {
      let n = ch && size > 0 ? max(1, min(tg ? 4 : mega ? min(6, Int64(luong)) : Int64(luong), (size + (1 << 20) - 1) >> 20)) : 1, buoc = tg ? (size / n / 524288 + 1) * 524288 : (size / n / 4096 + 1) * 4096; var s: [(a: Int64, b: Int64, p: Int64)] = []; if n == 1 { s = [(0, size > 0 ? size : -1, 0)] } else { var a: Int64 = 0; while a < size { s.append((a, min(a + buoc, size), a)); a += buoc } }; giu { v.segs = s }
      if let c = try? d.resourceValues(forKeys: [.volumeAvailableCapacityForImportantUsageKey]).volumeAvailableCapacityForImportantUsage, c > 0, c < size + (50 << 20) { throw Loi("Máy không đủ bộ nhớ để tải tệp này.") }; Kho.fm.createFile(atPath: ra.path, contents: nil) }
    dat(v, "size", size); dat(v, "etag", etag); l.da = v.segs.reduce(0) { $0 + $1.p - $1.a }; let fd = open(ra.path, O_RDWR); guard fd >= 0 else { throw Loi("Không ghi được tệp.") }; defer { close(fd) }; let g = DispatchGroup(), U = Hop(url)
    for i in v.segs.indices { g.enter(); Cau.luong { do { if tg { try tele(v, i, f, fd, l) } else { try mot(v, i, f, U, fd, l, ch) } } catch { l.k.lock(); let dau = l.loi == nil && !l.huy; if dau { l.loi = error }; l.k.unlock(); if dau { l.ngat() } }; g.leave() } }
    var truoc = l.da, t = Date(), toc = 0.0; while g.wait(timeout: .now() + 0.5) == .timedOut { let nay = l.da, t2 = Date(), w = Double(nay - truoc) / max(0.01, t2.timeIntervalSince(t)); toc = toc > 0 ? toc * 0.6 + w * 0.4 : w; dat(v, "speed", Int(toc)); dat(v, "done", nay); truoc = nay; t = t2; if !l.huy { bao(v) } }
    dat(v, "done", l.da); if l.huy { return nil }; if let e = l.loi { throw e }; let co = Int64(lseek(fd, 0, SEEK_END)); if size > 0 && co != size { giu { v.segs = [] }; throw Loi("Tệp tải về thiếu dữ liệu, hãy tải lại.") }
    let x = d.appendingPathComponent("x"); try Kho.fm.createDirectory(at: x, withIntermediateDirectories: true); let y = x.appendingPathComponent(v.ten); try? Kho.fm.removeItem(at: y); try Kho.fm.moveItem(at: ra, to: y); giu { v.segs = []; v.j["size"] = co; v.j["done"] = co; v.j["path"] = tuong(y) }; return y
  }
  private final class Hop { private let k = NSLock(); private var u: String; init(_ u: String) { self.u = u }; var url: String { get { k.lock(); defer { k.unlock() }; return u } set { k.lock(); u = newValue; k.unlock() } } }
  private struct Ma: LocalizedError { let c: Int; var errorDescription: String? { "Máy chủ trả lỗi \(c)." } }
  private static func ghi(_ v: Viec, _ i: Int, _ d: Data, _ p: inout Int64, _ fd: Int32, _ l: Luot) throws { var o = 0; try d.withUnsafeBytes { b in while o < d.count { let n = pwrite(fd, b.baseAddress! + o, d.count - o, off_t(p) + off_t(o)); if n <= 0 { throw errno == ENOSPC ? Loi("Máy đã đầy bộ nhớ.") : Loi("Không ghi được tệp.") }; o += n } }; p += Int64(d.count); giu { if i < v.segs.count { v.segs[i].p = p } }; l.k.lock(); l.da += Int64(d.count); l.k.unlock() }
  private static func mot(_ v: Viec, _ i: Int, _ f: Js, _ U: Hop, _ fd: Int32, _ l: Luot, _ chia: Bool) throws {
    let cr = f["crypt"] as? Js, h = f["headers"] as? Js; let s = giu { v.segs[i] }, b = s.b; var p = s.p, lan = 0
    while b < 0 || p < b { let dau = p; do {
        var vt = cr != nil ? p - p % 16 : p; let r: URLRequest; if cr != nil { r = try Mang.yc("\(U.url)/\(vt)-\(b - 1)", h, NGUYEN) } else if chia && b > 0 { r = try Mang.yc(U.url, h, ["Range": "bytes=\(p)-\(b - 1)", "Accept-Encoding": "identity"]) } else { r = try Mang.yc(U.url, h, NGUYEN); if p > 0 { l.k.lock(); l.da -= p; l.k.unlock(); p = 0; vt = 0 } }
        let d = goi(r, l); defer { thoi(d, l) }; let x = try d.mo(); if cr == nil && chia && b > 0 ? x.statusCode != 206 : x.statusCode / 100 != 2 { throw Ma(c: x.statusCode) }; let g = cr.map { GiaiMega($0, vt) }; var bo = Int(p - vt)
        while var z = try d.doc() { if let g = g { z = g.giai(z) }; if bo > 0 { let n = min(bo, z.count); z = Data(z.dropFirst(n)); bo -= n }; if b >= 0 && Int64(z.count) > b - p { z = Data(z.prefix(Int(b - p))) }; if z.isEmpty { if b >= 0 && p >= b { break }; continue }; try ghi(v, i, z, &p, fd, l); if l.huy { return } }
        if b < 0 { return }; if p < b { throw Loi("Kết nối bị ngắt giữa chừng.") }
      } catch { if let m = error as? Ma, m.c == 509 { throw Loi("MEGA báo mạng này đã dùng hết lượng tải miễn phí. Hãy đợi vài giờ rồi bấm tải tiếp, phần đã tải vẫn giữ.") }; if l.huy || l.loi != nil { return }; if p > dau { lan = 0 }; lan += 1; if lan > 5 { throw error }; if let m = error as? Ma, [401, 403, 410].contains(m.c), f["page"] != nil || f["mega"] != nil { U.url = try link(f) }; Thread.sleep(forTimeInterval: min(8, 0.5 * Double(1 << lan))) } }
  }
  private static func tele(_ v: Viec, _ i: Int, _ f: Js, _ fd: Int32, _ l: Luot) throws { let s = giu { v.segs[i] }; var p = s.p, lan = 0; while p < s.b && !l.huy { do { let g = p - p % 524288; var q = f["tg"] as? Js ?? [:]; q["pos"] = g; guard let d = Data(base64Encoded: try Cau.hoi("tgChunk", q, 90)), d.count > Int(p - g) else { throw Loi("Telegram trả thiếu dữ liệu.") }; try ghi(v, i, d.subdata(in: Int(p - g)..<min(d.count, Int(s.b - g))), &p, fd, l); lan = 0 } catch { lan += 1; if lan > 5 { throw error }; Thread.sleep(forTimeInterval: Double(1 << lan)) } } }
  private static func tenTu(_ cd: String?, _ u: URL) -> String { if let c = cd { if let r = c.range(of: "filename\\*\\s*=\\s*UTF-8''[^;]+", options: [.regularExpression, .caseInsensitive]) { let s = c[r].components(separatedBy: "''").dropFirst().joined(separator: "''").replacingOccurrences(of: "\"", with: ""); if let x = s.removingPercentEncoding { return x } }; if let r = c.range(of: "filename\\s*=\\s*\"?[^\";]+", options: [.regularExpression, .caseInsensitive]) { let t = c[r].drop { $0 != "=" }.dropFirst().trimmingCharacters(in: CharacterSet(charactersIn: " \"")); if let d = t.data(using: .isoLatin1), let x = String(data: d, encoding: .utf8) { return x }; return t } }; let x = u.lastPathComponent; return x.isEmpty || x == "/" ? "tep-tai-ve" : x }

  /* Sau khi tải: giải nén nếu cần rồi nhập kho */
  private static func khop(_ s: String, _ m: String) -> [String]? { guard let r = try? NSRegularExpression(pattern: m, options: .caseInsensitive), let k = r.firstMatch(in: s, range: NSRange(s.startIndex..., in: s)) else { return nil }; return (0..<k.numberOfRanges).map { Range(k.range(at: $0), in: s).map { String(s[$0]) } ?? "" } }
  private static func phan(_ n: String) -> (String, Int)? { if let m = khop(n, "^(.*)\\.part0*(\\d+)\\.rar$") { return (m[1].lowercased(), Int(m[2]) ?? 0) }; if let m = khop(n, "^(.*\\.(?:7z|zip|rar))\\.(\\d{3})$") { return (m[1].lowercased(), Int(m[2]) ?? 0) }; return nil }
  private static func nhap(_ v: Viec, _ f: URL, _ pw: String) throws {
    if giu({ tuGiai }), let ph = phan(v.ten) { // gom các phần về một chỗ khi đã tải đủ
      let cung = giu { ds.filter { phan($0.ten)?.0 == ph.0 && $0.sub == v.sub } }; for x in cung where x !== v && x.j["path"] as? String == nil { dat(v, "status", "done"); dat(v, "note", "Chờ đủ các phần rồi giải nén"); return }; guard let dau = cung.first(where: { phan($0.ten)?.1 == 1 }), let g = that(dau)?.deletingLastPathComponent() else { dat(v, "status", "done"); dat(v, "note", "Thiếu phần đầu của bộ tệp nén"); return }
      for x in cung where x !== dau { if let a = that(x) { let b = g.appendingPathComponent(a.lastPathComponent); if a != b { try Kho.fm.moveItem(at: a, to: b); dat(x, "path", tuong(b)) } }; dat(x, "status", "done"); dat(x, "note", "Đã gộp vào phần đầu"); bao(x) }; try giai(dau, pw); return }
    if giu({ tuGiai }), khop(v.ten, "\\.(zip|rar|7z|tar|tgz|tar\\.gz|tar\\.xz|iso|zip\\.001|7z\\.001|rar\\.001)$") != nil { try giai(v, pw); return }
    if let b = v.j["bia"] as? String, let d = Data(base64Encoded: b), !v.sub.isEmpty { try? d.write(to: Kho.phu("bia-album").appendingPathComponent(Kho.ma(Kho.sach(v.sub)))) }; let k = try Kho.nhapKho(f, v.sub); dat(v, "status", "done"); if k > 0 { dat(v, "note", "Đã vào thư viện"); try? Kho.fm.removeItem(at: tam(v.id)); Cau.phat("library", [:] as Js) } else { dat(v, "note", "Không phải tệp nhạc") }
  }
  private static let K7 = NSLock()
  private static func giai(_ v: Viec, _ pw: String) throws {
    guard let f = that(v) else { return }; let ra = tam(v.id).appendingPathComponent("ra"), log = tam(v.id).appendingPathComponent("7z.txt"); dat(v, "status", "extract"); dat(v, "needPw", false); dat(v, "note", nil); bao(v); var thu = [""]; if !pw.isEmpty { thu.append(pw) }; for m in giu({ matKhau }) where !thu.contains(m) { thu.append(m) }; var loi = "Tệp nén có mật khẩu", can = true
    for m in thu {
      try? Kho.fm.removeItem(at: ra); try Kho.fm.createDirectory(at: ra, withIntermediateDirectories: true); let a = ["7z", "x", "-y", "-aou", "-bsp1", "-bb0", "-bse1", "-sccUTF-8", "-mmt2", "-p" + m, "-o" + ra.path, "--", f.path]; var c: Int32 = 8, xong = false; let s = DispatchSemaphore(value: 0)
      Cau.luong { K7.lock(); var p = a.map { strdup($0) }; p.append(nil); c = tv_7z(Int32(a.count), &p, log.path); p.forEach { free($0) }; K7.unlock(); xong = true; s.signal() }
      while s.wait(timeout: .now() + 0.5) == .timedOut { if let t = try? String(contentsOf: log, encoding: .utf8), let r = t.range(of: "\\d+(?=%)", options: [.regularExpression, .backwards]) ?? t.suffix(60).range(of: "\\d+(?=%)", options: .regularExpression), let n = Int(t[r]) { dat(v, "pct", n); bao(v) } }; _ = xong
      let o = (try? Data(contentsOf: log)).map { String(decoding: $0, as: UTF8.self) } ?? ""
      if c == 0 || c == 1 { let ten = v.sub.isEmpty ? f.lastPathComponent.replacingOccurrences(of: "(?i)(\\.part0*1)?\\.(zip|rar|7z|tar|tgz|iso)(\\.\\w+)?$", with: "", options: .regularExpression) : v.sub, k = try Kho.nhapKho(ra, ten); try? Kho.fm.removeItem(at: ra); dat(v, "status", "done"); dat(v, "note", k > 0 ? "Đã giải nén \(k) bài" : "Đã giải nén, không có tệp nhạc"); if k > 0 { try? Kho.fm.removeItem(at: tam(v.id)) }; if !m.isEmpty { Cau.phat("mat-khau", m) }; bao(v); Cau.phat("library", [:] as Js); return }
      if khop(o, "wrong password|cannot open encrypted|enter password|headers error.*password") == nil { can = false; loi = khop(o, "Missing volume|Unexpected end of (archive|data)") != nil ? "Thiếu phần của bộ tệp nén, hoặc tệp tải chưa đủ." : "Không giải nén được: tệp hỏng hoặc sai định dạng."; Phat.ghi("7z \(c): " + o.replacingOccurrences(of: f.path, with: "…").suffix(300).replacingOccurrences(of: "\n", with: " ")); break }
    }; try? Kho.fm.removeItem(at: ra); dat(v, "status", "done"); dat(v, "needPw", can); dat(v, "note", can && !pw.isEmpty ? "Mật khẩu chưa đúng" : loi); bao(v)
  }
}
