import Foundation

struct WebConfiguration {
    enum SafeArea: String, CaseIterable {
        case all, top, bottom, left, right, horizontal, vertical, none, fullscreen
    }

    let start: URL
    let userAgent: String
    let debug: Bool
    let area: SafeArea

    init?(info: [String: Any], resources: URL) {
        let address = (info["WEBURL"] ?? info["BASE_URL"]) as? String ?? ""
        switch info["PP_START"] as? String ?? "network" {
        case "demo", "bundle":
            let directory = info["PP_START"] as? String == "bundle" ?
                resources.appendingPathComponent("pp-web", isDirectory: true) : resources
            let index = directory.appendingPathComponent("index.html")
            guard Self.local(index, inside: directory),
                  FileManager.default.isReadableFile(atPath: index.path),
                  (try? index.resourceValues(forKeys: [.isRegularFileKey]).isRegularFile) == true
            else { return nil }
            start = index
        case "network":
            guard !address.contains(where: { $0.isWhitespace || $0.isNewline || $0 == "\\" }),
                  let url = URL(string: address), Self.network(url)
            else { return nil }
            start = url
        default:
            return nil
        }
        userAgent = info["USERAGENT"] as? String ?? ""
        guard !userAgent.unicodeScalars.contains(where: CharacterSet.controlCharacters.contains) else { return nil }
        area = (info["FULLSCREEN"] as? Bool == true) ? .fullscreen :
            (SafeArea(rawValue: info["SAFEAREA"] as? String ?? "") ?? .all)
        #if DEBUG
        debug = info["DEBUG"] as? Bool ?? false
        #else
        debug = false
        #endif
    }

    static func network(_ url: URL) -> Bool {
        guard let scheme = url.scheme?.lowercased(), ["https", "http"].contains(scheme),
              let host = url.host, !host.isEmpty, url.user == nil, url.password == nil
        else { return false }
        if let port = url.port { return (1...65535).contains(port) }
        return true
    }

    static func local(_ url: URL, inside folder: URL) -> Bool {
        guard url.isFileURL, folder.isFileURL, url.host?.isEmpty != false,
              !url.path.contains("\\"), !url.path.contains("\0")
        else { return false }
        let base = folder.standardizedFileURL.resolvingSymlinksInPath().pathComponents
        let target = url.standardizedFileURL.resolvingSymlinksInPath().pathComponents
        return target.count > base.count && target.starts(with: base)
    }

    func permits(_ destination: URL) -> Bool {
        if Self.network(destination) { return true }
        return start.isFileURL && Self.local(destination, inside: start.deletingLastPathComponent())
    }

    // WKUserScript runs once per main document. Limit the bundled code to the opening origin.
    func script(_ body: String) -> String? {
        guard let encoded = try? JSONEncoder().encode(start.absoluteString),
              let literal = String(data: encoded, encoding: .utf8) else { return nil }
        return """
        (() => {
            const initial = new URL(\(literal));
            const current = new URL(location.href);
            if (initial.protocol === 'file:') {
                if (current.protocol !== 'file:' || current.host !== initial.host ||
                    !current.pathname.startsWith(new URL('.', initial).pathname)) return;
            } else if (current.origin !== initial.origin) return;
            (function() {
                \(body)
            }).call(window);
        })();
        """
    }
}
