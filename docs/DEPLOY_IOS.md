# 在苹果手机（iPhone）上部署与测试

目标是把「省钱官」以 **App 形式**在 iPhone 上使用，大致有三种方式。

## 一、Web 形式（最快，无需开发者账号）

### 1. 内网测试（手机和电脑同一 WiFi）

1. 电脑运行：`node server.js`（或 `npm start`）。
2. 查电脑局域网 IP（如 Windows：`ipconfig`，Mac：`ifconfig`）。
3. 手机 Safari 打开：`http://<电脑IP>:3000`（例如 `http://192.168.1.100:3000`）。
4. 可把该页「添加到主屏幕」，桌面会出现图标，类似 App 入口。

**条件**：无；手机能访问电脑即可。

### 2. 公网访问（手机任意网络都能用）

- 把当前项目部署到**公网服务器**（如云主机、Vercel/ Railway 等），用 HTTPS 域名访问。
- 手机 Safari 打开该 URL，同样可「添加到主屏幕」当入口。
- **条件**：有公网服务器或托管服务、域名（可选）、HTTPS 更佳。

### 3. PWA（更像 App：图标、全屏、可离线说明）

- 在项目里增加 **PWA** 支持：`manifest.json` + Service Worker（可选）。
- 用户用 Safari 打开你的网址后，浏览器会提示「添加到主屏幕」；添加后从主屏幕打开，可全屏、有独立图标。
- **条件**：同上，需要 HTTPS 网址（本地内网 IP 也可添加主屏幕，但无完整 PWA 提示）。

---

## 二、原生壳包一层（WebView 打包成 iOS App）

用 **Capacitor** 或 **Cordova** 把当前前端包成 iOS 应用，安装到手机。

### 条件

- **Mac** + **Xcode**（只能在这上面编译 iOS 应用）。
- **Apple 开发者账号**：
  - **免费账号**：可把 App 装到自己的 iPhone 上做真机调试，应用约 7 天后会过期，需重新装。
  - **付费账号（$99/年）**：可长期安装、用 TestFlight 发给他人测试、上架 App Store。

### 简要步骤（以 Capacitor 为例）

1. 前端已是静态页（如 `public/` 下的 HTML/JS/CSS），构建成可部署的静态包（若没有构建步骤，可直接用 `public` 目录）。
2. 在项目里安装 Capacitor，添加 iOS 平台：
   ```bash
   npm install @capacitor/core @capacitor/cli
   npx cap add ios
   ```
3. 把前端资源复制到 Capacitor 的 `www` 目录，然后：
   ```bash
   npx cap sync ios
   npx cap open ios
   ```
4. 在 Xcode 里选择真机、签名（用你的 Apple ID 或开发者账号），点击运行即可装到 iPhone 上。

这样做的效果：**入口是 App 图标，点开后里面是你们的网页**；后端仍需要部署在服务器上，App 里填的地址指向你们的 API 和页面。

---

## 三、完全原生 App（React Native / Flutter / 原生 Swift）

用原生或跨平台框架重写/实现 UI，通过 HTTP 调你们现有的后端 API。  
**条件**：Mac、Xcode、Apple 开发者账号（真机长期用建议付费）；开发成本高，适合打算正式做独立 App 时再考虑。

---

## 四、总结：在苹果手机上「当 App 用」需要什么

| 方式 | 条件 | 适合场景 |
|------|------|----------|
| **内网 + 浏览器** | 电脑跑服务 + 手机同 WiFi | 自己/团队内快速试 |
| **公网 + 浏览器 / 添加到主屏幕** | 有公网服务器（+ 域名 + HTTPS） | 分享给他人、当网页 App 用 |
| **PWA** | 同上 + 写 manifest/Service Worker | 希望有图标、全屏、更像 App |
| **Capacitor 打包成 iOS** | Mac、Xcode、Apple ID（免费可短期真机，长期需付费） | 想要一个真正的「安装包」、从 App 图标进入 |
| **完全原生 App** | Mac、Xcode、开发者账号、较多开发量 | 正式产品、要上架 App Store |

**建议**：  
- 先在内网用「电脑跑服务 + 手机 Safari 打开 + 添加到主屏幕」验证流程和体验。  
- 需要在外网或给别人用时，把服务部署到公网，手机用浏览器或 PWA 访问。  
- 确定要做成「可安装的 iOS App」再上 Capacitor + Xcode，并视情况申请付费开发者账号（TestFlight 或上架时必需）。
