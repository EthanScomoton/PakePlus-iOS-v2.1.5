//
//  WebView.swift
//  PakePlus
//
//  Created by Song on 2025/3/30.
//

import SwiftUI
import WebKit

struct WebView: UIViewRepresentable {
    let config: WebConfiguration
    @Binding var failed: Bool

    func makeUIView(context: Context) -> WKWebView {
        let settings = WKWebViewConfiguration()
        let scripts = settings.userContentController
        func addScript(_ name: String, suffix: String = "", at time: WKUserScriptInjectionTime) {
            guard let url = Bundle.main.url(forResource: name, withExtension: "js"),
                  let body = try? String(contentsOf: url, encoding: .utf8),
                  let source = config.script(body + "\n" + suffix) else { return }
            scripts.addUserScript(WKUserScript(source: source, injectionTime: time, forMainFrameOnly: true))
        }
        addScript("custom", at: .atDocumentStart)
        if config.debug {
            addScript("vConsole", suffix: "window.__pakeConsole = new window.VConsole();", at: .atDocumentEnd)
        }

        let view = WKWebView(frame: .zero, configuration: settings)
        view.navigationDelegate = context.coordinator
        view.allowsBackForwardNavigationGestures = true
        view.scrollView.contentInsetAdjustmentBehavior = .never
        if !config.userAgent.isEmpty { view.customUserAgent = config.userAgent }
        if #available(iOS 16.4, *) { view.isInspectable = config.debug }
        if config.start.isFileURL {
            view.loadFileURL(config.start, allowingReadAccessTo: config.start.deletingLastPathComponent())
        } else {
            view.load(URLRequest(url: config.start))
        }
        return view
    }

    func updateUIView(_ view: WKWebView, context: Context) {}

    static func dismantleUIView(_ view: WKWebView, coordinator: Coordinator) {
        view.navigationDelegate = nil
        view.stopLoading()
        view.configuration.userContentController.removeAllUserScripts()
    }

    func makeCoordinator() -> Coordinator { Coordinator(config: config, failed: $failed) }

    final class Coordinator: NSObject, WKNavigationDelegate {
        private let config: WebConfiguration
        @Binding private var failed: Bool

        init(config: WebConfiguration, failed: Binding<Bool>) {
            self.config = config
            self._failed = failed
        }

        func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                     decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            guard let url = action.request.url else { decisionHandler(.cancel); return }
            if action.targetFrame?.isMainFrame == false && url.absoluteString == "about:blank" {
                decisionHandler(.allow)
                return
            }
            guard config.permits(url) else { decisionHandler(.cancel); return }
            if action.targetFrame == nil {
                decisionHandler(.cancel)
                if action.navigationType == .linkActivated { webView.load(action.request) }
                return
            }
            decisionHandler(.allow)
        }

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            failed = false
        }

        func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
            showFailure(error)
        }

        func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!,
                     withError error: Error) {
            showFailure(error)
        }

        func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { failed = true }

        private func showFailure(_ error: Error) {
            let error = error as NSError
            if error.domain == NSURLErrorDomain && error.code == NSURLErrorCancelled { return }
            failed = true
        }
    }
}
