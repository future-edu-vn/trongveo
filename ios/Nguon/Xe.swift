import CarPlay
import UIKit

/// Thư viện cho màn hình xe, đọc từ xe.json do giao diện ghi sẵn (desktop/core/xe.js), và hàng đợi phien.json. Cùng cách làm với bản Android (Xe.java).
enum Xe {
  private static let k = NSRecursiveLock(); private static var dl: Js = [:], luc = Date.distantPast
  private static func doc(_ n: String) -> Any? { (try? Data(contentsOf: Cau.nha.appendingPathComponent(n + ".json"))).flatMap { try? JSONSerialization.jsonObject(with: $0) } }
  private static func ghi(_ n: String, _ v: Any) { if let d = try? JSONSerialization.data(withJSONObject: v) { try? d.write(to: Cau.nha.appendingPathComponent(n + ".json"), options: .atomic) } }
  private static func nhom(_ n: String) -> Js { k.lock(); defer { k.unlock() }; let u = Cau.nha.appendingPathComponent("xe.json"), m = (try? FileManager.default.attributesOfItem(atPath: u.path)[.modificationDate] as? Date) ?? .distantPast; if m != luc { luc = m; dl = doc("xe") as? Js ?? [:] }; return dl[n] as? Js ?? [:] }
  static func nut(_ i: String) -> [Any]? { nhom("nut")[i] as? [Any] }; static func bai(_ i: String) -> [Any]? { nhom("bai")[i] as? [Any] }; static func kenh(_ i: String) -> [Any]? { nhom("kenh")[i] as? [Any] }
  static func con(_ i: String) -> [String] { nut(i)?[2] as? [String] ?? [] }; static func chu(_ a: [Any]?, _ i: Int) -> String { a.flatMap { $0.indices.contains(i) ? $0[i] as? String : nil } ?? "" }

  static func phien() -> Js { doc("phien") as? Js ?? [:] }; static func ghiPhien(_ f: Js) { ghi("phien", f) }
  /// "nút" phát từ đầu, "nút|bài" từ bài đó, "nút|*" phát trộn; để trống là trộn cả thư viện.
  static func chon(_ ma: String) -> Js? {
    var i = ma.isEmpty ? "tatca|*" : ma; if nut(i) != nil { i += "|" }; guard let c = i.lastIndex(of: "|") else { return nil }; let n = String(i[..<c]), b = String(i[i.index(after: c)...])
    if let a = kenh(b) { return ["q": [["id": "radio:" + chu(a, 3), "live": true, "title": chu(a, 0), "artist": chu(a, 1), "nguon": ["radioPlay", ["url": chu(a, 2), "uuid": chu(a, 3)]]] as Js], "i": 0, "s": 0, "tron": false, "lap": "off"] }
    var l = con(n).filter { bai($0) != nil }; if l.isEmpty { return nil }; let tron = b == "*"; if tron { l.shuffle() }; let v = tron ? 0 : l.firstIndex(of: b) ?? 0, a = max(0, v - 200); return ["q": l[a..<min(l.count, v + 800)].map { ["id": $0] }, "i": v - a, "s": 0, "tron": tron, "lap": "off"]
  }
  static func thamSo(_ b: Js?) -> Js? { guard let b = b, let i = b["id"] as? String else { return nil }; if let a = bai(i) { return ["url": i, "ma": i, "title": chu(a, 0), "artist": chu(a, 1), "album": chu(a, 2)] }; guard let n = b["nguon"] as? [Any], n.count > 1, n[0] as? String == "radioPlay", let u = (n[1] as? Js)?["url"] as? String else { return nil }; return ["url": "tv:" + Cau.json(["url": u, "radio": true]), "ma": i, "title": b["title"] ?? "", "artist": b["artist"] ?? "", "album": ""] }
  static func viTri(_ f: Js, _ ma: String) -> Int { guard let q = f["q"] as? [Js], !q.isEmpty else { return -1 }; let i = min(max(0, f["i"] as? Int ?? 0), q.count - 1); return q[i]["id"] as? String == ma ? i : q.firstIndex { $0["id"] as? String == ma } ?? i }
  static func ke(_ f: Js, _ i: Int, _ d: Int, _ tuDong: Bool) -> Int { guard let q = f["q"] as? [Js], !q.isEmpty else { return -1 }; let lap = f["lap"] as? String ?? "off"; if tuDong && lap == "one" { return i }; for k in 1...q.count { var j = i + d * k; if j < 0 || j >= q.count { if lap != "all" { return -1 }; j = ((j % q.count) + q.count) % q.count }; if thamSo(q[j]) != nil { return j } }; return -1 }
  static func daNghe(_ i: String) { guard bai(i) != nil else { return }; k.lock(); defer { k.unlock() }; var a = doc("xe-nghe") as? [Js] ?? []; a.append(["id": i, "t": Int(Date().timeIntervalSince1970 * 1000)]); ghi("xe-nghe", Array(a.suffix(2000))) }
}

/// Màn hình CarPlay: thẻ Bài hát, Album, Danh sách, Radio và màn hình Đang phát chuẩn của Apple.
final class XeManHinh: UIResponder, CPTemplateApplicationSceneDelegate {
  static weak var toi: XeManHinh?; private var d: CPInterfaceController?, tab: CPTabBarTemplate?; private static let HINH = ["nhac": "music.note", "album": "square.stack", "danhsach": "music.note.list", "radio": "radio"]
  func templateApplicationScene(_ s: CPTemplateApplicationScene, didConnect c: CPInterfaceController) { XeManHinh.toi = self; d = c; Phat.ghi("nối CarPlay"); let t = CPTabBarTemplate(templates: goc()); tab = t; c.setRootTemplate(t, animated: false, completion: nil) }
  func templateApplicationScene(_ s: CPTemplateApplicationScene, didDisconnectInterfaceController c: CPInterfaceController) { d = nil; tab = nil; Phat.ghi("rời CarPlay") }
  func moi() { tab?.updateTemplates(goc()) }
  func goc() -> [CPTemplate] {
    let g = Xe.con("goc"); if g.isEmpty { let t = CPListTemplate(title: "Trong Veo", sections: []); t.emptyViewTitleVariants = ["Chưa có nhạc"]; t.emptyViewSubtitleVariants = ["Mở Trong Veo trên iPhone để thêm nhạc"]; t.tabImage = UIImage(systemName: "music.note"); return [t] }
    return g.prefix(CPTabBarTemplate.maximumTabCount).map { i in let t = trang(i); t.tabTitle = Xe.chu(Xe.nut(i), 0); t.tabImage = UIImage(systemName: XeManHinh.HINH[i] ?? "music.note"); return t }
  }
  func trang(_ i: String) -> CPListTemplate {
    let c = Xe.con(i), laBai = c.count > 1 && Xe.bai(c[0]) != nil; var l: [CPListItem] = []; if laBai { l.append(muc("Phát ngẫu nhiên", "", UIImage(systemName: "shuffle"), nil, i + "|*")) }
    for x in c.prefix(CPListTemplate.maximumItemCount - 1) { if let a = Xe.nut(x) { l.append(muc(Xe.chu(a, 0), Xe.chu(a, 1), nil, Xe.chu(a, 3), nil, x)) } else if let a = Xe.bai(x) { l.append(muc(Xe.chu(a, 0), Xe.chu(a, 1), nil, Xe.chu(a, 4), i + "|" + x)) } else if let a = Xe.kenh(x) { l.append(muc(Xe.chu(a, 0), Xe.chu(a, 1), UIImage(systemName: "dot.radiowaves.left.and.right"), nil, i + "|" + x)) } }
    return CPListTemplate(title: Xe.chu(Xe.nut(i), 0), sections: [CPListSection(items: l)])
  }
  private func muc(_ t: String, _ p: String, _ h: UIImage?, _ bia: String?, _ phat: String?, _ mo: String? = nil) -> CPListItem {
    let m = CPListItem(text: t, detailText: p, image: h ?? UIImage(systemName: "music.note")); if mo != nil { m.accessoryType = .disclosureIndicator }
    m.handler = { [weak self] _, xong in if let n = mo, let s = self { s.d?.pushTemplate(s.trang(n), animated: true) { _, _ in xong() } } else if let f = phat { Cau.luong { do { guard let q = Xe.chon(f) else { throw Loi("Không tìm thấy bài.") }; try Phat.batDau(q); DispatchQueue.main.async { if let d = self?.d, d.topTemplate !== CPNowPlayingTemplate.shared { d.pushTemplate(CPNowPlayingTemplate.shared, animated: true, completion: nil) }; xong() } } catch { DispatchQueue.main.async { self?.d?.presentTemplate(CPAlertTemplate(titleVariants: [error.localizedDescription], actions: [CPAlertAction(title: "Đóng", style: .cancel) { _ in self?.d?.dismissTemplate(animated: true, completion: nil) }]), animated: true, completion: nil); xong() } } } } else { xong() } }
    if let b = bia, !b.isEmpty { XeManHinh.anh.async { if let x = Kho.bia(b), let g = UIImage(data: x) { let z = CPListItem.maximumImageSize, r = UIGraphicsImageRenderer(size: z).image { _ in g.draw(in: CGRect(origin: .zero, size: z)) }; DispatchQueue.main.async { m.setImage(r) } } } }; return m
  }
  private static let anh = DispatchQueue(label: "bia-xe", qos: .utility)
}
