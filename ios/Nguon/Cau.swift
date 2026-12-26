import UIKit
import WebKit
import UniformTypeIdentifiers

typealias Js = [String: Any]
struct Loi: LocalizedError { let m: String; init(_ m: String) { self.m = m }; var errorDescription: String? { m } }

/// Cầu nối giữa giao diện web và iOS, cùng bộ lệnh với bản Android (Cau.java).
enum Cau {
  static let UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"
  static weak var man: ManChinh?; static var sanSang = false, truoc = false
  /// Giao diện đang ở trước mắt và nhận lệnh được. iOS cho phần web ngủ khi app xuống nền, nên lúc đó phần gốc tự lo hàng đợi.
  static var ui: Bool { truoc && sanSang }
  static func luong(_ f: @escaping () -> Void) { let t = Thread(block: f); t.stackSize = 4 << 20; t.start() }
  static func giaoDien<T>(_ f: () throws -> T) rethrows -> T { Thread.isMainThread ? try f() : try DispatchQueue.main.sync(execute: f) }
  static func json(_ v: Any?) -> String { guard let v = v, let d = try? JSONSerialization.data(withJSONObject: v, options: .fragmentsAllowed) else { return "null" }; return String(decoding: d, as: UTF8.self) }
  static func doc(_ s: String) -> Js { (try? JSONSerialization.jsonObject(with: Data(s.utf8))) as? Js ?? [:] }
  static func chay(_ s: String) { DispatchQueue.main.async { man?.web.evaluateJavaScript(s + ";0") } }
  static func phat(_ ten: String, _ d: Any) { DispatchQueue.main.async { if truoc { chay("window.__tv&&__tv.ev(\(json(ten)),\(json(d)))") } } }

  private static let k = NSCondition(); private static var hoiDap: [Int: (String?, String?)] = [:], so = 0
  /// Hỏi giao diện rồi chờ; không gọi từ luồng giao diện.
  static func hoi(_ loai: String, _ d: Js, _ giay: Double) throws -> String {
    guard ui else { throw Loi("Mở Trong Veo trên màn hình để tiếp tục bài này.") }; k.lock(); so += 1; let n = so; k.unlock(); chay("__tv.ask(\(n),\(json(loai)),\(json(d)))"); let h = Date(timeIntervalSinceNow: giay); k.lock(); defer { hoiDap[n] = nil; k.unlock() }
    while hoiDap[n] == nil { if !k.wait(until: h) { throw Loi("Ứng dụng không trả lời kịp.") } }; let r = hoiDap[n]!; if let e = r.1 { throw Loi(e) }; return r.0 ?? ""
  }
  static func dap(_ n: Int, _ v: String?, _ e: String?) { k.lock(); hoiDap[n] = (v, e); k.broadcast(); k.unlock() }
  static func goi(_ id: Int, _ lenh: String, _ ts: String) { luong { autoreleasepool { do { let v = try xuLy(lenh, doc(ts)); chay("__tv.ret(\(id),true,\(json(v)))") } catch { chay("__tv.ret(\(id),false,\(json(error.localizedDescription)))") } } } }

  static let nha: URL = { let u = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]; try? FileManager.default.createDirectory(at: u, withIntermediateDirectories: true); return u }()
  static func tep(_ k: String) throws -> URL { guard k.range(of: "^[a-z0-9-]{1,60}$", options: .regularExpression) != nil else { throw Loi("Tên dữ liệu sai.") }; return nha.appendingPathComponent(k + ".json") }
  static var ban: String { Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "?" }

  static func xuLy(_ l: String, _ p: Js) throws -> Any? {
    let s = { (k: String) in p[k] as? String ?? "" }
    switch l {
    case "sanSang": giaoDien { sanSang = true; man?.chiaSe() }
      #if DEBUG
      Thu.chay()
      #endif
      return nil
    case "phienBan": return ban
    case "doc": return try? String(contentsOf: tep(s("k")), encoding: .utf8)
    case "ghi": try Data(s("v").utf8).write(to: tep(s("k")), options: .atomic); return nil
    case "docKin": return Kin.doc()
    case "ghiKin": Kin.ghi(s("v")); return nil
    case "quet": return Kho.quet()
    case "xoa": return Kho.xoa(p["paths"] as? [String] ?? [])
    case "loi": return Kho.loi(s("path"))
    case "ghiLoi": try Data(s("text").utf8).write(to: Kho.phu("loi").appendingPathComponent(Kho.ma(s("path")) + ".lrc")); return nil
    case "coBia": return Kho.bia(s("id")) != nil
    case "ghiBia": try Kho.ghiBia(s("id"), p["b"] as? String); return nil
    case "http": return try Mang.http(p)
    case "mo": if let u = URL(string: s("url")) { DispatchQueue.main.async { UIApplication.shared.open(u) } }; return nil
    case "chonTep": guard let u = chon([UTType.javaScript, .plainText, .data], false).first else { return nil }; return try Kho.muon(u) { try String(contentsOf: u, encoding: .utf8) }
    case "vu": var a = [Double](repeating: 0, count: 2); tv_vu(&a); if p["pho"] as? Bool == true { var b = [Double](repeating: 0, count: 32); tv_pho(&b); a += b }; return a
    case "sangMan": let on = p["on"] as? Bool == true; DispatchQueue.main.async { UIApplication.shared.isIdleTimerDisabled = on }; return nil
    case "doTieng": return Phat.doTieng(true)
    case "chanDoan": let t = Phat.chanDoan(); DispatchQueue.main.async { UIPasteboard.general.string = t }; return t
    case "xinQuyen": let u = chon([.audio, .folder, .archive, .data], true); if !u.isEmpty { Kho.nhapNgoai(u) }; return nil
    case "xe": DispatchQueue.main.async { XeManHinh.toi?.moi() }; return nil
    case "hen": Phat.hen(p["phut"] as? Double ?? 0, p["het"] as? Bool == true); return nil
    case "tai.ds": return Tai.xem(); case "tai.them": return Tai.them(p); case "tai.lenh": return try Tai.lenh(p); case "tai.cai": Tai.cai(p); return nil
    case "phat", "sapPhat", "dung", "tiep", "tua", "am", "eq", "trangThai": return try Phat.lenh(l, p)
    default:
      #if DEBUG
      if l.hasPrefix("thu.") { return try Thu.lenh(l, p) }
      #endif
      throw Loi("Không có lệnh " + l)
    }
  }
  /// Mở bảng chọn tệp của iOS và chờ người dùng chọn.
  private static func chon(_ loai: [UTType], _ nhieu: Bool) -> [URL] { let c = DispatchSemaphore(value: 0); var r: [URL] = []; DispatchQueue.main.async { guard let m = man else { c.signal(); return }; let v = UIDocumentPickerViewController(forOpeningContentTypes: loai); v.allowsMultipleSelection = nhieu; v.delegate = m; m.daChon = { r = $0; c.signal() }; m.present(v, animated: true) }; c.wait(); return r }
}
/// Dữ liệu bí mật (phiên đăng nhập, mật khẩu) nằm trong Keychain.
enum Kin {
  private static let q: Js = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "vn.trongveo.app", kSecAttrAccount as String: "bi-mat"]
  static func doc() -> String? { var r: AnyObject?; var x = q; x[kSecReturnData as String] = true; guard SecItemCopyMatching(x as CFDictionary, &r) == errSecSuccess, let d = r as? Data else { return nil }; return String(data: d, encoding: .utf8) }
  static func ghi(_ s: String) { let v: Js = [kSecValueData as String: Data(s.utf8)]; if SecItemUpdate(q as CFDictionary, v as CFDictionary) == errSecItemNotFound { var x = q; x.merge(v) { $1 }; x[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly; SecItemAdd(x as CFDictionary, nil) } }
}
