# PakePlus iOS v2.1.5

用 Xcode 打开 `PakePlus.xcodeproj`，选择 PakePlus 和 iPhone 或 iPad 模拟器，直接运行会显示离线自检页。它能显示视口尺寸、检查 JavaScript、试写和读回一条临时存储记录。直接运行不会访问配置中的示例网站。

随仓库提供的生成配置选用了本地网页并启用调试。运行生成器会改用 `scripts/www/`，同时按配置更新原项目的应用标识。若需要与其他版本并存，请先改用独立的 `ios.id`。

## 如何生成自己的应用

在 macOS 上使用带 iOS 模拟器的 Xcode 16 或更新版、Node.js 20.9 或更新版和 pnpm 10.34.10。这里使用 Xcode 的同步文件组和系统自带的 `plutil`。工程最低系统为 iOS 15.6。

```sh
pnpm install --ignore-scripts --frozen-lockfile
pnpm test
pnpm run test:policy
pnpm run pp:worker
pnpm run build:sim
```

- 先在 `scripts/ppconfig.json` 中修改 `ios` 段。包名用 `id`，显示名称用 `showName`，版本用 1 至 3 段数字。图标 `icon` 是仓库内的 PNG、JPEG 或 WebP。只生成图标可运行 `pnpm run icon`。上架前还要自行设置开发团队、唯一包名和递增的构建号。
- 本地网页用 `isHtml: true`，把页面与相对资源放在 `scripts/www/` 下，入口为 `index.html`。脚本把网页拷到 `PakePlus/pp-web/`，Xcode 保留其子目录。编辑源目录后重新运行生成器。若修改过生成目录，须先保留自己的改动，并核对 `pp-web.files.json`，以免覆盖。
- 在线网页用 `isHtml: false` 和 `webUrl`。优先使用 HTTPS。显式 HTTP 入口会允许 WebKit 读取明文内容，此设置影响整个应用内的网页，勿传敏感数据。浏览器标识可在 `phone.webview.userAgent` 设置。
- `safeArea` 可取 `all`、`top`、`bottom`、`left`、`right`、`horizontal`、`vertical`、`none`、`fullscreen`。默认避开所有安全区，最后一项还会隐藏状态栏。`debug` 只在调试构建生效。
- 生成器会改动工程的 Debug 和 Release 设置、Info.plist、图标和生成目录。运行前保存工作区改动。只在一个进程中生成，失败时脚本会尝试回滚。原始自检页、可选脚本与用户源码保留。

## 各部分怎样配合

1. `scripts/ppworker.cjs` 和 `worker-utils.cjs` 核对路径、配置和图标，使用参数传递给系统工具。图标按照 `AppIcon.appiconset/Contents.json` 生成不带透明通道的 PNG。测试在独立临时工程中覆盖重复生成、特殊字符、切换、错误和回滚。
2. `PakePlusApp.swift` 启动 `ContentView.swift`。`WebConfiguration.swift` 读取 `PP_START`，分别处理自检页、网页包和网络地址。该版本沿用 `WEBURL`。本地起始文件不存在或地址非法时显示配置提示。另有 `TabBarView.swift` 与 `SideBarView.swift` 作为可选导航示例。
3. `WebView.swift` 使用 WKWebView，限制文件读取目录。主页面的自定义脚本与调试脚本按起始来源筛选。支持系统前后导航手势，载入失败可以重试。`tests/WebConfigurationTests.swift` 用 Debug 与优化两种模式验证入口、文件范围、控制字符、调试开关和安全区。
4. `.github/workflows/build.yml` 仅手动或推送 `v*` 标签时验证 iOS 构建，无写入或发布步骤。旧 `.github/back/`、`packages/` 是历史资料。`Makefile` 与 `control` 是单独的 Theos 打包路径，涉及移除旧签名，常规模拟器构建不调用它们。本地模拟器结果不代表真机签名或上架验证。

以下原有上游介绍供参考。本仓入口与构建方式以上文为准。

---

<h4 align="right"> 
<span href=".README.md">English</span> 
<a href="http://www.pakeplus.com/" 
style="margin: 0 10px;" >简体中文</a> 
<a href="https://github.com/Sjj1024/PakePlus/discussions/108">日本语</a>
</h4>  
<p align="center">
    <img src="https://github.com/Sjj1024/PakePlus/raw/main/docs/static/imgs/pakeplus.png" width=138/>
</p>  
<h1 align="center">PakePlus-iOS</h1>  
<p align="center"><strong>Turn any webpage/Vue/React and so on into desktop and mobile app under 5M with easy in few minutes</strong></p>

<p align="center">
    <a href="https://github.com/Sjj1024/PakePlus/releases"><img src="https://img.shields.io/github/v/release/Sjj1024/PakePlus?style=flat-square&logo=github" alt="Release"></a>
    <a href="https://github.com/Sjj1024/PakePlus/stargazers"><img src="https://img.shields.io/github/stars/Sjj1024/PakePlus?style=flat-square&logo=github" alt="Stars"></a>
    <a href="https://github.com/Sjj1024/PakePlus/stargazers"><img src="https://img.shields.io/github/forks/Sjj1024/PakePlus?style=flat-square&logo=github" alt="Forks"></a>
    <a href="https://github.com/Sjj1024/PakePlus/actions/workflows/build.yml"><img src="https://img.shields.io/github/actions/workflow/status/Sjj1024/PakePlus/build.yml?style=flat-square&logo=github" alt="Build"></a>
    <a href="https://github.com/Sjj1024/PakePlus/blob/main/LICENSE"><img src="https://img.shields.io/github/license/Sjj1024/PakePlus?style=flat-square&logo=github" alt="License"></a>
    <a href="https://hellogithub.com/repository/d148f8fac78b45fe9b94c82757c3f86b" target="_blank"><img src="https://api.hellogithub.com/v1/widgets/recommend.svg?rid=d148f8fac78b45fe9b94c82757c3f86b&claim_uid=LXfeQOxRDEmSUGC&theme=small" alt="Featured｜HelloGitHub"></a>
</p>

<div align="left">PakePlus supports Mac, Windows, Linux, and Android & iOS. There’s no need to install complex dependencies locally— all you need is a Github Token. Plus, PakePlus is only about 10MB in size. For the latest version, please see the <a href="[#popular-packages](https://github.com/Sjj1024/PakePlus/releases)">release page</a>. or visit: <a href="https://pakeplus.pages.dev" target="_blank">PakePlus Web</a>. Check the README for information on <a href="#popular-packages">popular packages</a> and <a href="#development">custom development</a>. Feel free to share your suggestions in the <a href="https://github.com/Sjj1024/PakePlus/discussions">discussion area</a>.</div>

https://github.com/user-attachments/assets/b88bf541-0b26-4020-9eec-da79e1734fc9

## Features

-   🎐 Approximately 20 times smaller than Electron (less than 5MB!) and 10 times faster.
-   🚀 Built with Rust Tauri, PakePlus is lighter and faster than JavaScript-based frameworks.
-   📦 Comes with rich built-in features — supports shortcuts, immersive windows, and minimalist customization.
-   👻 PakePlus is a minimalist tool that replaces traditional packaging with Tauri for cross-platform desktop apps.
-   📲 Uses native frameworks to package Android and iOS apps — smaller and faster than Tauri2.
-   🤗 Easy to use — just one GitHub Token is all you need to get a desktop app.
-   🌹 No need to install complex dependencies locally — use GitHub Actions for cloud-based automatic packaging.
-   🧑‍🤝‍🧑 Internationalization support — automatically follows your system language.
-   💡 Supports custom JavaScript injection — write your own JS to inject into the page.
-   🎨 Beautiful and user-friendly UI — better experience for beginners, supports Chinese names for packaging.
-   📡 Usable directly via the web, but the client offers stronger functionality and is recommended.
-   🔐 Data security — your token is stored only locally, and your project stays safely in your own Git repo.
-   🍀 Supports static file packaging — drop in a compiled dist folder or index.html from Vue/React to create a client app.
-   🐞 Debug mode supported — find and eliminate bugs during preview or release.
-   💬 If you run into any issues, feel free to join our technical community for help.

## Use Cases

-   Have a website? Instantly turn it into a app and elevate its appearance.
-   Have a Vue/React project and don’t want to buy a server? Package it as a desktop app.
-   Want your Cocos game to run as a cross-platform client? No problem.
-   Need to build your Unity project as a cross-platform client? Also no problem.
-   Hide your website address from casual sharing or bots scraping your content.
-   For internal company platforms — restrict access to your site via a dedicated client only.
-   Turn any website into your custom client — inject JS for automation and custom features.
-   Annoyed by website ads? Hide them with powerful JS.
-   Want to use Tauri2 but the environment is too heavy? Use PakePlus instead!

## Popular Packages

<img src=https://sjj1024.github.io/PakePlus/static/imgs/preview.webp  width=1920/>

PakePlus supports installation packages for both ARM and Intel architectures. Most popular program installation packages only include the ARM architecture for macOS and the Intel architecture for Windows. If you need installation packages for additional architectures, please use PakePlus to compile the required package separately.

<table>
    <tr>
        <td>DeepSeek
            <a href="https://github.com/Sjj1024/PakePlus/releases/download/OtherFiles/DeepSeek_0.0.1_aarch64.dmg">Mac(Arm)</a>
            <a href="https://github.com/Sjj1024/PakePlus/releases/download/OtherFiles/DeepSeek_0.0.1_x64-setup.exe">Windows(x64)</a>
            <a href="https://github.com/Sjj1024/PakePlus/releases/download/OtherFiles/DeepSeek_0.0.1_amd64.deb">Linux(x64)</a>
        </td>
        <td>X (Twitter)
            <a href="https://github.com/codegirle/PakePlus/releases/download/Twitter/Twitter_0.0.1_aarch64.dmg">Mac(Arm)</a>
            <a href="https://github.com/codegirle/PakePlus/releases/download/Twitter/Twitter_0.0.1_x64-setup.exe">Windows(x64)</a>
            <a href="https://github.com/codegirle/PakePlus/releases/download/Twitter/twitter_0.0.1_amd64.deb">Linux(x64)</a>
        </td>
    </tr>
    <tr>
        <td><img src=https://sjj1024.github.io/PakePlus/static/imgs/deepseek.png width=600/></td>
        <td><img src=https://sjj1024.github.io/PakePlus/static/imgs/xtwitter.png width=600/></td>
    </tr>
    <tr>
        <td>YouTube
            <a href="https://github.com/codegirle/PakePlus/releases/download/YouTube/YouTube_0.0.2_aarch64.dmg">Mac(Arm)</a>
            <a href="https://github.com/codegirle/PakePlus/releases/download/YouTube/YouTube_0.0.2_x64-setup.exe">Windows(x64)</a>
            <a href="https://github.com/codegirle/PakePlus/releases/download/YouTube/you-tube_0.0.2_amd64.deb">Linux(x64)</a>
        </td>
        <td>小红书
            <a href="https://github.com/Sjj1024/PakePlus/releases/download/OtherFiles/_0.0.1_aarch64.dmg">Mac(Arm)</a>
            <a href="https://github.com/Sjj1024/PakePlus/releases/download/OtherFiles/_0.0.1_x64-setup.exe">Windows(x64)</a>
            <a href="https://github.com/Sjj1024/PakePlus/releases/download/OtherFiles/_0.0.1_amd64.deb">Linux(x64)</a>
        </td>
    </tr>
    <tr>
        <td><img src=https://sjj1024.github.io/PakePlus/static/imgs/youtube.png width=600/></td>
        <td><img src=https://sjj1024.github.io/PakePlus/static/imgs/hongshu.png width=600/></td>
    </tr>
        <tr>
        <td>Tiktok
            <a href="https://github.com/codegirle/PakePlus/releases/download/Tiktok/Tiktok_0.0.2_aarch64.dmg">Mac(Arm)</a>
            <a href="https://github.com/codegirle/PakePlus/releases/download/Tiktok/Tiktok_0.0.2_x64-setup.exe">Windows(x64)</a>
            <a href="https://github.com/codegirle/PakePlus/releases/download/Tiktok/tiktok_0.0.2_amd64.deb">Linux(x64)</a>
        </td>
        <td>抖音
            <a href="https://github.com/codegirle/PakePlus/releases/download/Douyin/Douyin_0.0.2_aarch64.dmg">Mac(Arm)</a>
            <a href="https://github.com/codegirle/PakePlus/releases/download/Douyin/Douyin_0.0.2_x64-setup.exe">Windows(x64)</a>
            <a href="https://github.com/codegirle/PakePlus/releases/download/Douyin/douyin_0.0.2_amd64.deb">Linux(x64)</a>
        </td>
    </tr>
    <tr>
        <td><img src=https://sjj1024.github.io/PakePlus/static/imgs/tiktok.png width=600/></td>
        <td><img src=https://sjj1024.github.io/PakePlus/static/imgs/douyin.png width=600/></td>
    </tr>
</table>

## Getting Started

1. Download the app from the release page：https://github.com/Sjj1024/PakePlus/releases,  
   double-click to install, and run the app. or visit web: <a href="https://pakeplus.pages.dev" target="_blank">PakePlus Web</a>

2. Configure a Github Token, create a new project, and set up the configurations. get token guide:  
   <a href="https://sjj1024.github.io/PakePlus/index_en.html">English</a> <a href="https://pakeplus.com/guide/token.html" style="margin: 0 50px;">简体中文</a><a href="https://sjj1024.github.io/PakePlus/index_ja.html">日本语</a>

```
Explanation of Github Token permissions:
1. For the beta version, token permissions required:
All repositories: Fork an original template repository
Actions: Manage GitHub actions
Administration: Fork and manage files in the repository
Contents: Add, delete, modify, and find repository contents
Issues: Submit issues to PakePlus

1. For the classic version, token permissions required:
repo: Fork and manage template code
workflow: Compile and release your software
```

1. You can preview the app in a new window and click the publish button to package the app.
2. You can download the app from the release page.

## FAQ

1. Mac users may see an “App is damaged” warning on installation. click cancel and Run the following command, then reopen the app:（This is because the application requires an official signature to avoid the prompt of "The application is damaged" popping up after installation. However, the cost of the official signature is $99 per year... Therefore, it is necessary to manually bypass the signature to use it normally）

```sh
sudo xattr -r -d com.apple.quarantine /Applications/PakePlus.app
```

1. When you package the app, Mac users may see an “App is damaged” warning on installation. click cancel and Run the following command, then reopen the app:

```sh
sudo xattr -r -d com.apple.quarantine /Applications/YourAppName.app
```

3. If you encounter any issues while using the program, please download the latest version, as versions developed before 2025 were based on Tauri v1.0. In 2025, Tauri was upgraded to v2.0. If the latest version still has issues, please submit an issue with detailed information so that we can update and resolve it more quickly.

4. After you add the GitHub Token, PakePlus will fork a PakePlus repository into your own repository. All your future projects will rely on this repository for creation and compilation, so please do not delete your PakePlus repository.

## Developing PakePlus

If you want to develop PakePlus locally, ensure your environment is prepared beforehand. Make sure Rust `>=1.63` and Node `>=16` (e.g., `16.18.1`) are installed on your computer. For installation guidance, please refer to the [Tauri Documentation](https://tauri.app/v1/guides/getting-started/prerequisites).

If you’re unfamiliar with these, it’s best to try the one-click packaging tool above.

```sh
# Install dependencies
pnpm i

# Local development [Right-click to open debug mode.]
pnpm run dev

# Package the app
pnpm run build

```

## Support

1. wechat and group，my wechat is lanxingme，welcome to join the wechat group.
 <p align="center" style="display:flex; justify-content: flex-start;" >
    <img src="https://github.com/Sjj1024/PakePlus/raw/main/docs/static/imgs/mywx.png" width=200/>
    <img src="https://github.com/Sjj1024/PakePlus/raw/main/docs/static/imgs/wxcode.png" width=200/>
    <img src="https://github.com/Sjj1024/PakePlus/raw/main/docs/static/imgs/qq.jpg" width=200/>
 </p>

2. 💖If PakePlus has brought joy to your life, feel free to support it.
 <p align="center" style="display:flex; justify-content: flex-start;">
    <img src="https://github.com/Sjj1024/PakePlus/raw/main/docs/static/imgs/sponsor.webp" width=620/>
 </p>
