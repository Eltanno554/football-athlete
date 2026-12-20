import SwiftUI
import UIKit
import WebKit

struct AppWebView: UIViewRepresentable {
    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let configuration = WKWebViewConfiguration()
        configuration.userContentController.add(context.coordinator, name: "health")
        let view = WKWebView(frame: .zero, configuration: configuration)
        view.navigationDelegate = context.coordinator
        view.uiDelegate = context.coordinator
        view.isOpaque = false
        view.backgroundColor = UIColor(red: 0.96, green: 0.95, blue: 0.98, alpha: 1)
        context.coordinator.webView = view
        if let page = Bundle.main.url(forResource: "index", withExtension: "html") {
            view.loadFileURL(page, allowingReadAccessTo: Bundle.main.bundleURL)
        }
        return view
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}

    final class Coordinator: NSObject, WKScriptMessageHandler, WKNavigationDelegate, WKUIDelegate {
        weak var webView: WKWebView?
        private let health = HealthReader()
        private var syncing = false
        private var pageReady = false

        override init() {
            super.init()
            NotificationCenter.default.addObserver(
                self, selector: #selector(enteredForeground),
                name: UIApplication.willEnterForegroundNotification, object: nil
            )
        }

        deinit { NotificationCenter.default.removeObserver(self) }

        @objc private func enteredForeground() {
            if pageReady && UserDefaults.standard.bool(forKey: "healthConnected") {
                synchronize()
            }
        }

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            pageReady = true
            if UserDefaults.standard.bool(forKey: "healthConnected") {
                synchronize()
            }
        }

        func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
                     decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            guard let url = navigationAction.request.url, url.isFileURL,
                  url.standardizedFileURL.path.hasPrefix(Bundle.main.bundleURL.standardizedFileURL.path + "/") else {
                decisionHandler(.cancel)
                return
            }
            decisionHandler(.allow)
        }

        func userContentController(_ userContentController: WKUserContentController,
                                   didReceive message: WKScriptMessage) {
            guard message.frameInfo.isMainFrame else { return }
            if let payload = message.body as? [String: String], let action = payload["action"] {
                if action == "export", let contents = payload["contents"] {
                    exportBackup(contents)
                    return
                }
                if action == "saveWorkout" {
                    saveWorkout(payload)
                    return
                }
            }
            guard let action = message.body as? String else { return }
            switch action {
            case "connect":
                Task {
                    do {
                        try await health.authorize()
                        UserDefaults.standard.set(true, forKey: "healthConnected")
                        synchronize()
                    } catch {
                        send(["error": "Apple Health konnte nicht verbunden werden: \(error.localizedDescription)"])
                    }
                }
            case "refresh":
                if UserDefaults.standard.bool(forKey: "healthConnected") {
                    synchronize()
                } else {
                    send(["error": "Bitte zuerst „Apple Health verbinden“ wählen."])
                }
            default:
                break
            }
        }

        private func synchronize() {
            guard !syncing else { return }
            syncing = true
            Task {
                defer { syncing = false }
                do {
                    let result = try await health.readSnapshot()
                    send(["health": result])
                } catch {
                    send(["error": "Apple Health konnte nicht aktualisiert werden: \(error.localizedDescription)"])
                }
            }
        }

        private func saveWorkout(_ payload: [String: String]) {
            guard let sessionId = payload["sessionId"],
                  let startedAt = payload["startedAt"],
                  let durationMin = Double(payload["durationMin"] ?? ""),
                  let kcalEstimate = Double(payload["kcalEstimate"] ?? ""),
                  let activity = payload["activity"] else {
                sendWorkoutExport(sessionId: payload["sessionId"] ?? "", error: "Ungültige Workout-Daten.")
                return
            }
            Task {
                do {
                    try await health.saveWorkout(
                        sessionId: sessionId, startedAt: startedAt, durationMin: durationMin,
                        kcalEstimate: kcalEstimate, activity: activity
                    )
                    sendWorkoutExport(sessionId: sessionId)
                } catch {
                    sendWorkoutExport(sessionId: sessionId, error: error.localizedDescription)
                }
            }
        }

        private func sendWorkoutExport(sessionId: String, error: String? = nil) {
            var result: [String: Any] = ["sessionId": sessionId]
            if let error { result["error"] = error }
            webView?.callAsyncJavaScript(
                "window.receiveHealthWorkoutExport(result)",
                arguments: ["result": result],
                in: nil,
                in: .page
            ) { response in
                if case .failure(let failure) = response {
                    NSLog("Health-Export-Antwort konnte nicht angezeigt werden: %@", failure.localizedDescription)
                }
            }
        }

        private func send(_ payload: [String: Any]) {
            webView?.callAsyncJavaScript(
                "window.receiveNativeHealth(result)",
                arguments: ["result": payload],
                in: nil,
                in: .page
            ) { result in
                if case .failure(let error) = result {
                    NSLog("Health-Antwort konnte nicht angezeigt werden: %@", error.localizedDescription)
                }
            }
        }

        private func exportBackup(_ contents: String) {
            let url = FileManager.default.temporaryDirectory.appendingPathComponent("football-athlete-backup.json")
            do {
                try contents.write(to: url, atomically: true, encoding: .utf8)
                let sheet = UIActivityViewController(activityItems: [url], applicationActivities: nil)
                sheet.completionWithItemsHandler = { _, _, _, _ in
                    do { try FileManager.default.removeItem(at: url) }
                    catch { NSLog("Temporäre Sicherung konnte nicht entfernt werden: %@", error.localizedDescription) }
                }
                present(sheet) {
                    do { try FileManager.default.removeItem(at: url) }
                    catch { NSLog("Temporäre Sicherung konnte nicht entfernt werden: %@", error.localizedDescription) }
                }
            } catch {
                send(["error": "Sicherung konnte nicht erstellt werden: \(error.localizedDescription)"])
            }
        }

        func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
                     initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
            let alert = UIAlertController(title: "Football Athlete", message: message, preferredStyle: .alert)
            alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler() })
            present(alert, completion: completionHandler)
        }

        func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                     initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
            let alert = UIAlertController(title: "Football Athlete", message: message, preferredStyle: .alert)
            alert.addAction(UIAlertAction(title: "Abbrechen", style: .cancel) { _ in completionHandler(false) })
            alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(true) })
            present(alert) { completionHandler(false) }
        }

        private func present(_ controller: UIViewController, completion: () -> Void) {
            guard let presenter = webView?.window?.rootViewController else { completion(); return }
            presenter.present(controller, animated: true)
        }
    }
}
