#if DEBUG
import CarPlay
import UIKit
import WebKit

/// Chỉ có trong bản thử trên máy mô phỏng: chạy Documents/thu.js trong giao diện thật rồi ghi kết quả ra tệp. Bản phát hành không có phần này.
enum Thu {
  private static var roi = false
  static func ghi(_ t: String, _ s: String) { try? Data(s.utf8).write(to: Kho.goc.appendingPathComponent(t), options: .atomic) }
  static func chay() { guard !roi, ProcessInfo.processInfo.environment["THU"] != nil, let m = try? String(contentsOf: Kho.goc.appendingPathComponent("thu.js"), encoding: .utf8) else { return }; roi = true; DispatchQueue.main.async { Cau.man?.web.callAsyncJavaScript(m, arguments: [:], in: nil, in: .page) { r in switch r { case .success(let v): ghi("xong.txt", "\(v)"); case .failure(let e): ghi("xong.txt", "HỎNG \(e)") } } } }
  static func lenh(_ l: String, _ p: Js) throws -> Any? {
    switch l {
    case "thu.in": let u = Kho.goc.appendingPathComponent("nhatky.txt"), c = (try? String(contentsOf: u, encoding: .utf8)) ?? ""; ghi("nhatky.txt", c + (p["s"] as? String ?? "") + "\n"); return nil
    case "thu.anh": ghi("anh.txt", p["n"] as? String ?? "x"); while FileManager.default.fileExists(atPath: Kho.goc.appendingPathComponent("anh.txt").path) { Thread.sleep(forTimeInterval: 0.2) }; return nil
    case "thu.nen": Cau.giaoDien { Cau.truoc = p["on"] as? Bool != true; if Cau.truoc { Phat.raTruoc() } else { Phat.xuongNen() } }; return nil
    case "thu.ke": Cau.giaoDien { Phat.ke(p["d"] as? Int ?? 1) }; return nil
    case "thu.xe": return Cau.giaoDien { XeManHinh().goc().map { t -> Js in let l = t as? CPListTemplate; return ["ten": l?.tabTitle ?? "", "muc": (l?.sections.first?.items ?? []).compactMap { ($0 as? CPListItem)?.text }] } }
    case "thu.mo": return XeManHinh.dem(p["id"] as? String ?? "")
    case "thu.chon": guard let f = Xe.chon(p["id"] as? String ?? "") else { throw Loi("không có " + "\(p)") }; try Phat.batDau(f); return nil
    default: throw Loi("Không có lệnh " + l) }
  }
}
extension XeManHinh { static func dem(_ i: String) -> [String] { Cau.giaoDien { XeManHinh().trang(i).sections.first?.items.compactMap { ($0 as? CPListItem)?.text } ?? [] } } }
#endif
