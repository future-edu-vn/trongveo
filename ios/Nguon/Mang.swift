import Foundation

/// Một phản hồi HTTP đọc dần theo kiểu chặn (chạy ngoài luồng giao diện), có hãm khi bên nhận chưa kịp đọc.
final class Dong {
  private let c = NSCondition(); private var q = Data(), xong = false, loi: Error?, ham = false; private(set) var rep: HTTPURLResponse?; fileprivate(set) var chan = false; var task: URLSessionDataTask!
  func mo() throws -> HTTPURLResponse { c.lock(); defer { c.unlock() }; while rep == nil && loi == nil && !xong { c.wait() }; if let r = rep { return r }; throw loi ?? Loi("Không kết nối được máy chủ. Hãy kiểm tra mạng.") }
  /// Trả nil khi hết dữ liệu.
  func doc(_ n: Int = 1 << 17) throws -> Data? { c.lock(); defer { c.unlock() }; while q.isEmpty && loi == nil && !xong { c.wait() }; if q.isEmpty { if let l = loi { throw l }; return nil }; let d = Data(q.prefix(n)); q.removeFirst(d.count); if q.isEmpty { q = Data() }; if ham && q.count < 1 << 19 { ham = false; task.resume() }; return d }
  func het(_ max: Int) throws -> Data { var d = Data(); while let x = try doc() { d.append(x); if d.count > max { huy(); throw Loi("Dữ liệu quá lớn.") } }; return d }
  func huy() { task.cancel() }
  fileprivate func nhan(_ r: HTTPURLResponse) { c.lock(); rep = r; c.broadcast(); c.unlock() }
  fileprivate func nhan(_ d: Data) { c.lock(); q.append(d); if q.count > 1 << 21 && !ham { ham = true; task.suspend() }; c.broadcast(); c.unlock() }
  fileprivate func het(_ e: Error?) { c.lock(); loi = e; xong = true; c.broadcast(); c.unlock() }
}
final class Mang: NSObject, URLSessionDataDelegate {
  static let toi = Mang(); private let k = NSLock(); private var ds: [Int: Dong] = [:]
  private lazy var s: URLSession = { let c = URLSessionConfiguration.default; c.httpShouldSetCookies = false; c.httpCookieStorage = nil; c.urlCache = nil; c.httpMaximumConnectionsPerHost = 64; c.timeoutIntervalForRequest = 40; c.timeoutIntervalForResource = 864000; return URLSession(configuration: c, delegate: self, delegateQueue: nil) }()
  static func yc(_ u: String, _ h: Js? = nil, _ them: [String: String] = [:]) throws -> URLRequest { guard let x = URL(string: u) ?? URL(string: u.addingPercentEncoding(withAllowedCharacters: .urlFragmentAllowed) ?? ""), x.host != nil else { throw Loi("Địa chỉ không hợp lệ.") }; var r = URLRequest(url: x); r.setValue(Cau.UA, forHTTPHeaderField: "User-Agent"); for (n, v) in h ?? [:] { r.setValue("\(v)", forHTTPHeaderField: n) }; for (n, v) in them { r.setValue(v, forHTTPHeaderField: n) }; return r }
  func goi(_ r: URLRequest, chan: Bool = false) -> Dong { let d = Dong(); d.chan = chan; let t = s.dataTask(with: r); d.task = t; k.lock(); ds[t.taskIdentifier] = d; k.unlock(); t.resume(); return d }
  private func cua(_ t: URLSessionTask) -> Dong? { k.lock(); defer { k.unlock() }; return ds[t.taskIdentifier] }
  func urlSession(_ s: URLSession, task t: URLSessionTask, willPerformHTTPRedirection r: HTTPURLResponse, newRequest n: URLRequest, completionHandler h: @escaping (URLRequest?) -> Void) { h(cua(t)?.chan == true ? nil : n) }
  func urlSession(_ s: URLSession, dataTask t: URLSessionDataTask, didReceive r: URLResponse, completionHandler h: @escaping (URLSession.ResponseDisposition) -> Void) { if let x = r as? HTTPURLResponse { cua(t)?.nhan(x) }; h(.allow) }
  func urlSession(_ s: URLSession, dataTask t: URLSessionDataTask, didReceive d: Data) { cua(t)?.nhan(d) }
  func urlSession(_ s: URLSession, task t: URLSessionTask, didCompleteWithError e: Error?) { let d = cua(t); k.lock(); ds[t.taskIdentifier] = nil; k.unlock(); d?.het(e.map { x in (x as NSError).code == NSURLErrorCancelled ? Loi("Đã dừng.") : Loi("Không kết nối được máy chủ. Hãy kiểm tra mạng.") }) }

  /// Địa chỉ nội bộ, extension không được chạm tới.
  static func noiBo(_ host: String) -> Bool {
    var g = addrinfo(), r: UnsafeMutablePointer<addrinfo>?; g.ai_socktype = SOCK_STREAM; guard getaddrinfo(host, nil, &g, &r) == 0 else { return true }; defer { freeaddrinfo(r) }; var p = r
    while let x = p { if x.pointee.ai_family == AF_INET { let a = x.pointee.ai_addr.withMemoryRebound(to: sockaddr_in.self, capacity: 1) { UInt32(bigEndian: $0.pointee.sin_addr.s_addr) }, b = a >> 24, c = (a >> 16) & 255; if b == 0 || b == 127 || b == 10 || (b == 169 && c == 254) || (b == 192 && c == 168) || (b == 172 && c & 240 == 16) || (b == 100 && c & 192 == 64) { return true } } else if x.pointee.ai_family == AF_INET6 { let a = x.pointee.ai_addr.withMemoryRebound(to: sockaddr_in6.self, capacity: 1) { withUnsafeBytes(of: $0.pointee.sin6_addr) { [UInt8]($0) } }; if a[0] & 0xfe == 0xfc || (a[0] == 0xfe && a[1] & 0xc0 == 0x80) || a[0..<15].allSatisfy({ $0 == 0 }) { return true } }; p = x.pointee.ai_next }; return false
  }
  static func hopLe(_ hosts: [String], _ h: String) -> Bool { hosts.contains { $0.hasPrefix("*.") ? h == $0.dropFirst(2) || h.hasSuffix($0.dropFirst(1)) : h == $0 } }
  /// Lệnh http của lớp nối. hosts có giá trị khi extension gọi: chỉ https, đúng máy chủ đã khai, kể cả sau chuyển hướng.
  static func http(_ p: Js) throws -> Js {
    var url = p["url"] as? String ?? ""; let hosts = p["hosts"] as? [String], b64 = p["b64"] as? Bool == true, H = p["headers"] as? Js
    for _ in 0..<6 {
      var r = try yc(url, H); if let h = hosts { guard r.url?.scheme == "https", let x = r.url?.host, hopLe(h, x) else { throw Loi("Extension chưa khai báo máy chủ \(r.url?.host ?? "").") }; if noiBo(x) { throw Loi("Extension không được truy cập mạng nội bộ.") } }
      r.httpMethod = p["method"] as? String ?? "GET"; if let b = p["body"] as? String { r.httpBody = Data(b.utf8) }
      let d = toi.goi(r, chan: hosts != nil), x = try d.mo(); var h: Js = [:]; for (n, v) in x.allHeaderFields { h["\(n)".lowercased()] = "\(v)" }
      if hosts != nil, (300..<400).contains(x.statusCode), let l = h["location"] as? String, let n = URL(string: l, relativeTo: r.url) { d.huy(); url = n.absoluteString; continue }
      if b64, x.statusCode == 200, let g = H?["range"] as? String, !g.isEmpty, !(h["content-type"] as? String ?? "").hasPrefix("text/html") { d.huy(); return ["status": 200, "url": x.url?.absoluteString ?? url, "headers": h, "body": ""] } // máy chủ không chịu trả từng đoạn: đừng kéo cả tệp
      let b = try d.het(8 << 20); return ["status": x.statusCode, "url": x.url?.absoluteString ?? url, "headers": h, "body": b64 ? b.base64EncodedString() : String(decoding: b, as: UTF8.self)]
    }; throw Loi("Máy chủ chuyển hướng quá nhiều lần.")
  }
}

/// AES-CTR cho tệp MEGA, bắt đầu ở vị trí chia hết cho 16.
final class GiaiMega {
  private var c: CCCryptorRef?
  init(_ cr: Js, _ vt: Int64) { let k = GiaiMega.hex(cr["key"]), n = GiaiMega.hex(cr["nonce"]); var iv = Array(n.prefix(8)) + [UInt8](repeating: 0, count: 8); let s = UInt64(vt / 16); for i in 0..<8 { iv[15 - i] = UInt8((s >> (8 * UInt64(i))) & 255) }; CCCryptorCreateWithMode(CCOperation(kCCDecrypt), CCMode(kCCModeCTR), CCAlgorithm(kCCAlgorithmAES), CCPadding(ccNoPadding), iv, k, k.count, nil, 0, 0, CCModeOptions(kCCModeOptionCTR_BE), &c) }
  deinit { if c != nil { CCCryptorRelease(c) } }
  func giai(_ d: Data) -> Data { var o = Data(count: d.count), n = 0; let m = d.count; _ = o.withUnsafeMutableBytes { x in d.withUnsafeBytes { y in CCCryptorUpdate(c, y.baseAddress, m, x.baseAddress, m, &n) } }; return o }
  static func hex(_ s: Any?) -> [UInt8] { let c = Array((s as? String ?? "").utf8); return stride(from: 0, to: c.count - 1, by: 2).map { UInt8(String(decoding: c[$0...$0 + 1], as: UTF8.self), radix: 16) ?? 0 } }
}

/// Đọc một đoạn của tệp ở xa, hoặc một bài trong tệp .zip ở xa, để phát ngay.
enum NgheXa {
  /// Đọc [tu, tu+dai) của bài, đưa từng khúc cho nhan; nhan trả false là thôi.
  static func doc(_ o: Js, _ tu: Int64, _ dai: Int64, _ nhan: (Data) -> Bool) throws {
    if let t = o["tg"] as? Js { var p = tu; while p < tu + dai { let g = p - p % 524288; var q = t; q["pos"] = g; guard let d = Data(base64Encoded: try Cau.hoi("tgChunk", q, 60)), d.count > Int(p - g) else { throw Loi("Telegram trả thiếu dữ liệu.") }; let x = d.subdata(in: Int(p - g)..<min(d.count, Int(tu + dai - g))); p += Int64(x.count); if !nhan(x) { return } }; return }
    guard let z = o["z"] as? Js else { return try doan(o, tu, tu + dai, nhan) }; let a = so(z["a"]); if so(z["m"]) == 0 { return try doan(o, a + tu, a + tu + dai, nhan) }; try Bung.lay(o, z).doc(tu, tu + dai, nhan)
  }
  static func so(_ v: Any?) -> Int64 { (v as? NSNumber)?.int64Value ?? 0 }
  static func doan(_ o: Js, _ a: Int64, _ b: Int64, _ nhan: (Data) -> Bool) throws {
    let cr = o["crypt"] as? Js, p = cr == nil ? a : a - a % 16, u = o["url"] as? String ?? ""; let r = try Mang.yc(cr == nil ? u : "\(u)/\(p)-\(b - 1)", o["headers"] as? Js, cr == nil ? ["Range": "bytes=\(a)-\(b - 1)", "Accept-Encoding": "identity"] : ["Accept-Encoding": "identity"])
    let d = Mang.toi.goi(r); defer { d.huy() }; let x = try d.mo(); if cr == nil ? x.statusCode != 206 : x.statusCode / 100 != 2 { throw Loi(x.statusCode == 509 ? "MEGA báo mạng này đã dùng hết lượng tải miễn phí." : "Máy chủ trả lỗi \(x.statusCode).") }
    let g = cr.map { GiaiMega($0, p) }; var bo = Int(a - p), con = b - a; while con > 0 { guard var v = try d.doc() else { throw Loi("Kết nối bị ngắt giữa chừng.") }; if let g = g { v = g.giai(v) }; if bo > 0 { let n = min(bo, v.count); v = Data(v.dropFirst(n)); bo -= n }; if v.isEmpty { continue }; if Int64(v.count) > con { v = Data(v.prefix(Int(con))) }; con -= Int64(v.count); if !nhan(v) { return } }
  }
  /// Bài bị nén trong .zip: bung dần ra tệp tạm, phần nào có rồi thì phát phần đó.
  final class Bung {
    private static var ds: [(String, Bung)] = [], k = NSLock(); private let c = NSCondition(), tep: URL; private var co: Int64 = 0, xong = false, bo = false, loi: Error?
    static func lay(_ o: Js, _ z: Js) -> Bung {
      k.lock(); defer { k.unlock() }; let m = o["m"] as? Js, f = m?["file"] as? Js, ma = Kho.ma(["mega", "page", "url"].map { "\(f?[$0] ?? "")" }.joined() + "\(m?["tu"] ?? "")\(m == nil ? o["url"] ?? "" : "")|\(z["a"] ?? 0)"); if let i = ds.firstIndex(where: { $0.0 == ma }) { let x = ds.remove(at: i); if x.1.loi == nil { ds.append(x); return x.1 }; x.1.huy() }
      while ds.count > 5 { ds.removeFirst().1.huy() }; let x = Bung(ma); ds.append((ma, x)); Cau.luong { x.chay(o, z) }; return x
    }
    init(_ ma: String) { let d = Kho.tam.appendingPathComponent("nghe-xa"); try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true); tep = d.appendingPathComponent(ma + "-\(UInt32.random(in: 0...UInt32.max))"); FileManager.default.createFile(atPath: tep.path, contents: nil) }
    private func chay(_ o: Js, _ z: Js) {
      let a = so(z["a"]), het = a + so(z["c"]), u = so(z["u"]); var p = a, lan = 0, s = z_stream(); inflateInit2_(&s, -15, ZLIB_VERSION, Int32(MemoryLayout<z_stream>.size)); defer { inflateEnd(&s) }; var r = [UInt8](repeating: 0, count: 1 << 17), cuoi = false
      do {
        let f = try FileHandle(forWritingTo: tep); defer { try? f.close() }
        func bung(_ d: Data) throws { var v = [UInt8](d); let m = v.count; try v.withUnsafeMutableBufferPointer { b in s.next_in = b.baseAddress; s.avail_in = UInt32(m); repeat { let n = r.count, t: Int32 = r.withUnsafeMutableBufferPointer { q in s.next_out = q.baseAddress; s.avail_out = UInt32(n); return inflate(&s, Z_NO_FLUSH) }; let k = n - Int(s.avail_out); if k > 0 { try f.write(contentsOf: Data(r[0..<k])); c.lock(); co += Int64(k); c.broadcast(); c.unlock() }; if t == Z_STREAM_END { cuoi = true; return }; if t != Z_OK && t != Z_BUF_ERROR { throw Loi("Bài này trong tệp nén bị hỏng.") } } while s.avail_out == 0 || s.avail_in > 0 } }
        while !cuoi && !bo { do { try NgheXa.doan(o, p, het) { d in p += Int64(d.count); lan = 0; do { try bung(d) } catch { self.loi = error; return false }; return !cuoi && !self.bo }; if loi != nil { throw loi! }; if p >= het && !cuoi { throw Loi("Bài này trong tệp nén bị hỏng.") } } catch { if bo || loi != nil || p >= het { throw error }; lan += 1; if lan > 4 { throw error }; Thread.sleep(forTimeInterval: 0.4 * Double(1 << lan)) } }
        c.lock(); if co == u { xong = true } else { loi = Loi("Bài này trong tệp nén bị hỏng.") }; c.broadcast(); c.unlock()
      } catch { c.lock(); loi = error; c.broadcast(); c.unlock() }
    }
    func huy() { c.lock(); bo = true; if loi == nil && !xong { loi = Loi("Đã dừng.") }; c.broadcast(); c.unlock(); try? FileManager.default.removeItem(at: tep) }
    func doc(_ a: Int64, _ b: Int64, _ nhan: (Data) -> Bool) throws { let f = try FileHandle(forReadingFrom: tep); defer { try? f.close() }; var p = a; while p < b { c.lock(); while co <= p && loi == nil && !xong { c.wait() }; let e = min(co, b), l = loi; c.unlock(); if e <= p { if let l = l { throw l }; return }; try f.seek(toOffset: UInt64(p)); guard let d = try f.read(upToCount: Int(min(e - p, 1 << 18))), !d.isEmpty else { return }; p += Int64(d.count); if !nhan(d) { return } } }
  }
}
