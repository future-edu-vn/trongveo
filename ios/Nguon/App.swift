import UIKit
import WebKit
import CarPlay
import AVFoundation

@main final class App: UIResponder, UIApplicationDelegate {
  func application(_ a: UIApplication, didFinishLaunchingWithOptions o: [UIApplication.LaunchOptionsKey: Any]?) -> Bool { Phat.khoiDong(); Tai.khoiDong(); return true }
  func application(_ a: UIApplication, configurationForConnecting s: UISceneSession, options: UIScene.ConnectionOptions) -> UISceneConfiguration {
    if s.role == .carTemplateApplication { let c = UISceneConfiguration(name: "Xe", sessionRole: s.role); c.delegateClass = XeManHinh.self; return c }
    let c = UISceneConfiguration(name: "Chinh", sessionRole: s.role); c.delegateClass = CuaSo.self; return c
  }
}
final class CuaSo: UIResponder, UIWindowSceneDelegate {
  var window: UIWindow?
  func scene(_ s: UIScene, willConnectTo ss: UISceneSession, options o: UIScene.ConnectionOptions) { guard let w = s as? UIWindowScene else { return }; let m = ManChinh(); window = UIWindow(windowScene: w); window?.rootViewController = m; window?.makeKeyAndVisible(); Cau.man = m; mo(o.urlContexts) }
  func scene(_ s: UIScene, openURLContexts c: Set<UIOpenURLContext>) { mo(c) }
  private func mo(_ c: Set<UIOpenURLContext>) { let u = c.map(\.url).filter(\.isFileURL); if !u.isEmpty { Cau.luong { Kho.nhapNgoai(u); Cau.phat("library", [:] as Js) } }; for x in c.map(\.url) where x.scheme == "trongveo-link" { if let t = URLComponents(url: x, resolvingAgainstBaseURL: false)?.queryItems?.first(where: { $0.name == "u" })?.value { Cau.man?.cho = t; if Cau.sanSang { Cau.man?.chiaSe() } } } }
  func sceneWillEnterForeground(_ s: UIScene) { Cau.truoc = true; Phat.raTruoc(); Tai.raTruoc() }
  func sceneDidEnterBackground(_ s: UIScene) { var id = UIBackgroundTaskIdentifier.invalid; id = UIApplication.shared.beginBackgroundTask { UIApplication.shared.endBackgroundTask(id) }; DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) { Phat.xuongNen(); if !Tai.dangChay { UIApplication.shared.endBackgroundTask(id) } }; Cau.truoc = false }
  func sceneDidDisconnect(_ s: UIScene) { Cau.truoc = false; Cau.sanSang = false }
}

final class ManChinh: UIViewController, WKScriptMessageHandler, WKURLSchemeHandler, WKNavigationDelegate, UIDocumentPickerDelegate {
  var web: WKWebView!; var cho: String?; var daChon: (([URL]) -> Void)?; private var theo: NSKeyValueObservation?, dung = Set<ObjectIdentifier>()
  override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }
  override func viewDidLoad() {
    let c = WKWebViewConfiguration(); c.setURLSchemeHandler(self, forURLScheme: "trongveo"); c.allowsInlineMediaPlayback = true; for n in ["goi", "dap", "nhatky"] { c.userContentController.add(self, name: n) }
    c.userContentController.addUserScript(WKUserScript(source: "window.TV_ANDROID={ios:1,goi:(a,b,c)=>webkit.messageHandlers.goi.postMessage([a,b,c]),dap:(a,b,c)=>webkit.messageHandlers.dap.postMessage([a,b,c])};addEventListener('error',e=>webkit.messageHandlers.nhatky.postMessage(String(e.message)+' '+(e.filename||'')+':'+e.lineno));addEventListener('unhandledrejection',e=>webkit.messageHandlers.nhatky.postMessage('promise '+String(e.reason&&(e.reason.stack||e.reason.message)||e.reason)));", injectionTime: .atDocumentStart, forMainFrameOnly: true))
    web = WKWebView(frame: .zero, configuration: c); web.navigationDelegate = self; web.isOpaque = false; web.backgroundColor = .clear; web.scrollView.bounces = false; web.scrollView.contentInsetAdjustmentBehavior = .never; web.translatesAutoresizingMaskIntoConstraints = false; if #available(iOS 16.4, *) { web.isInspectable = true }
    view.backgroundColor = UIColor(red: 0.09, green: 0.063, blue: 0.055, alpha: 1); view.addSubview(web); let g = view.safeAreaLayoutGuide; NSLayoutConstraint.activate([web.topAnchor.constraint(equalTo: g.topAnchor), web.bottomAnchor.constraint(equalTo: g.bottomAnchor), web.leadingAnchor.constraint(equalTo: g.leadingAnchor), web.trailingAnchor.constraint(equalTo: g.trailingAnchor)])
    theo = web.observe(\.underPageBackgroundColor) { [weak self] w, _ in self?.view.backgroundColor = w.underPageBackgroundColor }; web.load(URLRequest(url: URL(string: "trongveo://app/index.html")!))
  }
  func chiaSe() { if let t = cho { cho = nil; Cau.phat("chia-se", ["text": t]) } }
  func userContentController(_ u: WKUserContentController, didReceive m: WKScriptMessage) { guard m.name != "nhatky" else { NSLog("TVJS %@", "\(m.body)"); return }; guard let a = m.body as? [Any], a.count == 3 else { return }; if m.name == "goi", let i = a[0] as? Int, let l = a[1] as? String, let t = a[2] as? String { Cau.goi(i, l, t) } else if let n = a[0] as? Int { Cau.dap(n, a[1] as? String, a[2] as? String) } }
  func webViewWebContentProcessDidTerminate(_ w: WKWebView) { Cau.sanSang = false; w.reload() }
  func webView(_ w: WKWebView, decidePolicyFor n: WKNavigationAction, decisionHandler h: @escaping (WKNavigationActionPolicy) -> Void) { h(n.request.url?.scheme == "trongveo" ? .allow : .cancel) }
  func documentPicker(_ c: UIDocumentPickerViewController, didPickDocumentsAt u: [URL]) { daChon?(u); daChon = nil }
  func documentPickerWasCancelled(_ c: UIDocumentPickerViewController) { daChon?([]); daChon = nil }

  private static let MIME = ["html": "text/html", "js": "text/javascript", "css": "text/css", "woff2": "font/woff2", "png": "image/png", "json": "application/json"]
  func webView(_ w: WKWebView, start t: WKURLSchemeTask) {
    guard let u = t.request.url, let h = u.host else { return }; let id = ObjectIdentifier(t), p = String(u.path.dropFirst()); dung.remove(id)
    Cau.luong { [weak self] in
      var d: Data?, m = "image/jpeg"
      switch h { case "app", "ext": if !p.contains("..") { d = try? Data(contentsOf: Bundle.main.bundleURL.appendingPathComponent("ui/" + p)); m = ManChinh.MIME[(p as NSString).pathExtension] ?? "application/octet-stream" }
      case "cover": d = Kho.bia(p)
      case "tg": let x = p.split(separator: "/"); if x.count == 2, let n = Int(x[1]), let s = try? Cau.hoi("tgImage", ["chat": String(x[0]), "msg": n], 40) { d = Data(base64Encoded: s) }
      default: break }
      DispatchQueue.main.async { guard let self = self, self.dung.remove(id) == nil else { return }; let b = d ?? Data(); var H = ["Content-Type": m.hasPrefix("text") ? m + "; charset=utf-8" : m, "Content-Length": "\(b.count)", "Access-Control-Allow-Origin": "*"]; if h == "cover" || h == "tg" { H["Cache-Control"] = "max-age=86400" }; t.didReceive(HTTPURLResponse(url: u, statusCode: b.isEmpty ? 404 : 200, httpVersion: "HTTP/1.1", headerFields: H)!); t.didReceive(b); t.didFinish() }
    }
  }
  func webView(_ w: WKWebView, stop t: WKURLSchemeTask) { dung.insert(ObjectIdentifier(t)) }
}
