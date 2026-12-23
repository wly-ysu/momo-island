# 摸摸岛 · Momo Island 🐾

用鼠标或手指给三只猫、一只金毛和一只垂耳兔顺毛。摸摸头，看它眯眼。点「翻身」摸肚子，换到侧面再试试尾巴。

[直接玩](https://momodao.netlify.app/) · [添加到主屏幕](https://momodao.netlify.app/pet/) · [下载和校验文件](https://github.com/wly-ysu/momo-island/releases/latest)

![橘子在窗前](docs/pet.jpg)

## 选一个版本

| 设备 | 入口 | 用法 |
| --- | --- | --- |
| Windows 10 / 11 x64 | [桌宠与互动壁纸 EXE](https://github.com/wly-ysu/momo-island/releases/download/v1.1.0/MomoIsland-Setup-1.1.0-x64.exe) | 左键抚摸桌宠，右键拖动。鼠标滑过壁纸中的动物即可互动。右键菜单可以单独关壁纸，退出或卸载后露出原背景。安装包未做 Windows 代码签名。 |
| Android 8+ 手机、平板 | [Android APK](https://github.com/wly-ysu/momo-island/releases/download/v1.1.0/MomoIsland-Android-1.0.0.apk) | 安装后选姿势，点「设为壁纸」。在没有图标的位置轻点或短距离滑动，部分桌面会接管手势。系统须支持动态壁纸，应用内需要较新的 WebView。 |
| iPhone、iPad | [Safari 打开](https://momodao.netlify.app/pet/) | 分享 → 添加到主屏幕。点图标进入全屏互动。仅在网页应用内操作，无 IPA 或系统互动墙纸。 |
| 电脑和移动浏览器 | [免安装网页版](https://momodao.netlify.app/) | 可查看在线人数和人气排行。 |
| 已有 Lively 的 Windows 用户 | [可选壁纸 ZIP](https://github.com/wly-ysu/momo-island/releases/download/v1.1.0/MomoIsland-Lively-1.0.zip) | 直接拖进 Lively Wallpaper。上面的 EXE 已内置互动壁纸。 |

![桌宠操作预览](docs/windows.png)

## 本地开发

推荐 Node.js 24。在仓库根目录运行以下命令，网页无需安装 npm 依赖。

```sh
cd web
npm test
npm run build
npx serve public
```

静态预览支持抚摸。人气统计需要独立部署 [Worker](web/worker/index.js)，绑定自己的 D1 数据库为 DB，执行 [建表 SQL](web/drizzle/0000_island_visits.sql)，让 /api/island 指向该服务。自建站请将 Worker 中额外允许的来源改为自己的域名，并同步修改测试。仓库仅包含表结构。客户端、壁纸和主屏幕版不向线上人气榜写数据。

在 [apps](apps/README.md) 目录运行 npm ci，再按平台选择构建命令。

- Windows 使用 npm run build 和 npm test。需要 MSVC、Windows SDK、NSIS 3 和 PowerShell 7。
- Android 使用 npm run android。需要 Windows、PowerShell 7、JDK 21、Android SDK 和 Build Tools。首次构建生成自己的本地签名，升级请沿用同一签名。
- 主屏幕网页和 Lively 使用 npm run wall。再执行 node tools/package-web.cjs 可导出网页 ZIP。把解压后的内容部署到独立 HTTPS 站点根目录，保留 /pet/ 和 /assets/。首次访问联网，已缓存的姿势可离线重开。

## 本次测试范围

Windows x64 实机验证安装、桌宠、4K 壁纸和卸载还原。Android 14 模拟器验证手机与平板布局、应用启动和壁纸触摸。Chrome 与 WebKit 分别测试了 21 和 9 组本地视口，覆盖横竖屏。苹果设备仅验证 WebKit 视口，尚未在 iOS 或 iPadOS 真机上验收。Lively 包通过离线浏览器检查，未在 Lively 客户端中实测。

## 许可与素材

项目代码采用 [MIT](LICENSE)。动物为 AI 生成的虚拟形象，五段动物录音来自 Freesound，原作者标为 CC0。详见[素材说明](web/ART.md)。第三方依赖保留各自许可。
