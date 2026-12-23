# 摸摸岛桌宠和互动壁纸

五只动物共用相邻项目 web/public 下的照片、声音和姿势数据。此处构建不会修改原站，也不向人气统计接口发送记录。

在 Windows x64 上使用 Node 22、PowerShell 7。先运行 npm ci。生成文件位于 build 和 out。

* Windows 桌宠需要 MSVC、Windows SDK 和 NSIS 3。运行 npm run build、npm test。npm run test:setup 会在 build/test-installs 下测试安装、重装和卸载。
* npm run wall 生成 Windows 的 Lively ZIP、Android 本地资源和主屏幕网页。npm run test:wall 需要 Playwright、Chromium 与 WebKit。可用 MOMO_PLAYWRIGHT 指向已有的 playwright 模块路径。
* Android 需要 JDK 21、Android SDK 及 Build Tools。指定 JAVA_HOME 和 ANDROID_HOME 后运行 npm run android。升级现有安装必须沿用本机 .android-local 下的签名。密钥和凭据不能放进交付包或版本库。
* 网站的主屏幕版仅在 /pet/ 下注册服务工作线程。tools/home-package.cjs 可用 MOMO_STATIC_RELEASE 指定原站静态发布目录，将主屏幕版合入副本。不要直接用 build/home 覆盖生产站。

## Windows 1.1

桌宠与互动壁纸共用同一个进程、声音偏好和姿势选择。src/background.h 在 Explorer 图标层下创建临时子窗口，逐屏取景。没有调用更换系统墙纸的接口。退出时销毁子窗口，卸载器先通知进程正常退出，再移除本应用的文件、快捷方式和设置。Lively ZIP 可独立使用，安装 EXE 无需 Lively。

构建完成后检查桌面图标能打开、任务栏能使用、鼠标划过动物有反馈、右键可以关闭或重开壁纸。关闭应用、从系统设置卸载后分别确认原有背景可见。Explorer 内部窗口结构可能因系统更新而改变。

## 安卓回归检查

在模拟器中选择橘子，点摸背、设为壁纸，确认系统预览并设为主屏幕。切换 1280×900、1280×720 和 720×1560，检查尾巴反馈、切换前后台、横竖屏和重新打开。横屏高度可能低于取景高度，缩放计算须保留小数。再选择金毛翻身并更新壁纸，检查横屏和竖屏的构图切换。桌面翻页和系统手势仍可能截获滑动。
