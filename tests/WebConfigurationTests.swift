import Foundation

@main
struct ConfigurationTests {
    static func main() throws {
        var passed = 0
        func expect(_ value: @autoclosure () -> Bool, _ description: String) {
            guard value() else { fatalError(description) }
            passed += 1
        }
        let files = FileManager.default
        let root = files.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
        let site = root.appendingPathComponent("pp-web", isDirectory: true)
        try files.createDirectory(at: site, withIntermediateDirectories: true)
        defer { try? files.removeItem(at: root) }
        func parse(_ info: [String: Any]) -> WebConfiguration? {
            WebConfiguration(info: info, resources: root)
        }
        for bad in ["", "file:///tmp/example", "relative", "https://", "https://user@example.org",
                    "https://example.org:0", "https://example.org:65536", "javascript:void(0)",
                    "https://example.org/a b", "data:text/plain,abc", "https://example.org\\other"] {
            expect(parse(["WEBURL": bad]) == nil, "Invalid address accepted")
        }
        expect(parse([:]) == nil, "Missing start")
        expect(parse(["PP_START":"bad"]) == nil, "Unknown start mode")
        expect(parse(["PP_START":"bundle"]) == nil, "Missing packaged page")
        expect(parse(["PP_START":"demo"]) == nil, "Missing demo")
        for key in ["WEBURL", "BASE_URL"] {
            let url = "https://example.org:443/path?q=one&b=two"
            guard let cfg = parse([key:url,"USERAGENT":"App 1.0","SAFEAREA":"top","DEBUG":true]) else {
                fatalError("Network config rejected")
            }
            expect(cfg.start.absoluteString == url, "Query changed")
            expect(cfg.area == .top, "Top padding")
            expect(cfg.userAgent == "App 1.0", "User agent")
            #if DEBUG
            expect(cfg.debug, "Debug inspection unavailable")
            #else
            expect(!cfg.debug, "Inspection in release")
            #endif
            expect(cfg.permits(URL(string: "https://another.example.org")!), "Network navigation")
            expect(!cfg.permits(root.appendingPathComponent("index.html")), "Network to file")
            expect(!cfg.permits(URL(string:"data:text/plain,test")!), "Unsupported scheme")
            expect(parse([key:url,"USERAGENT":"agent\nbad"]) == nil, "Control character in user agent")
            expect(parse([key:url,"SAFEAREA":"unknown"])?.area == .all, "Safe default")
            expect(parse([key:url,"FULLSCREEN":true])?.area == .fullscreen, "Legacy full screen")
            for area in WebConfiguration.SafeArea.allCases {
                expect(parse([key:url,"SAFEAREA":area.rawValue])?.area == area, "Safe area")
            }
        }
        let index = site.appendingPathComponent("index.html")
        try Data("test".utf8).write(to: index)
        let outside = root.appendingPathComponent("index.html")
        try Data("outside".utf8).write(to: outside)
        let link = site.appendingPathComponent("external")
        try files.createSymbolicLink(at: link, withDestinationURL: outside)
        guard let local = parse(["PP_START":"bundle"]) else { fatalError("Bundle unavailable") }
        expect(local.start == index, "Wrong entry file")
        expect(local.permits(site.appendingPathComponent("assets/x.html")), "Nested local page")
        expect(!local.permits(outside), "Permission above bundle root")
        expect(!local.permits(link), "Symlink outside bundle")
        expect(!local.permits(root.appendingPathComponent("pp-web-other/index.html")), "Sibling with same prefix")
        expect(!local.permits(URL(string:"file://example.org/tmp/a")!), "Remote file host")
        expect(parse(["PP_START":"demo"])?.start == outside, "Bundled demo")
        expect(parse(["PP_START":"network","WEBURL":"https://pakeplus.com.example.org/"])?.start.isFileURL == false,
               "Website name must not select local mode")
        expect(local.script("window.test = 1;")?.contains("window.test = 1;") == true, "No user script")
        print("WebConfiguration:", passed, "checks passed")
    }
}
