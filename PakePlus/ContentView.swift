//
//  ContentView.swift
//  PakePlus
//
//  Created by Song on 2025/3/29.
//

import SwiftUI

struct ContentView: View {
    private let config = Bundle.main.resourceURL.flatMap {
        WebConfiguration(info: Bundle.main.infoDictionary ?? [:], resources: $0)
    }
    @State private var failed = false
    @State private var reloadID = UUID()

    var body: some View {
        if let config = config {
            ZStack {
                WebView(config: config, failed: $failed)
                    .id(reloadID)
                    .ignoresSafeArea(.container, edges: config.area.ignoredEdges)
                    .accessibilityHidden(failed)
                if failed {
                    Color(uiColor: .systemBackground).ignoresSafeArea()
                    VStack(spacing: 16) {
                        Text("无法打开网页").font(.headline)
                        Text("请检查网络连接或本地网页文件。").foregroundStyle(.secondary)
                        Button("重新加载") {
                            failed = false
                            reloadID = UUID()
                        }
                        .buttonStyle(.borderedProminent)
                        .controlSize(.large)
                    }.multilineTextAlignment(.center).padding(24)
                }
            }
            .statusBarHidden(config.area == .fullscreen)
        } else {
            VStack(spacing: 12) {
                Text("无法读取起始页").font(.headline)
                Text("请检查网页地址或本地 index.html，重新生成应用配置。")
                    .foregroundStyle(.secondary)
            }
            .multilineTextAlignment(.center)
            .padding(24)
        }
    }
}

private extension WebConfiguration.SafeArea {
    var ignoredEdges: Edge.Set {
        switch self {
        case .all: return []
        case .top: return [.leading, .trailing, .bottom]
        case .bottom: return [.leading, .trailing, .top]
        case .left: return [.top, .bottom, .trailing]
        case .right: return [.top, .bottom, .leading]
        case .horizontal: return [.top, .bottom]
        case .vertical: return [.leading, .trailing]
        case .none, .fullscreen: return .all
        }
    }
}
