# 省钱官 DealMaster AI - 简单演示

基于《DealMaster AI 商业计划与底层设计》的演示：输入目标商品（品牌-商品），由 **DeepSeek API** 或 **Agent+Skill** 生成省钱方案与可替换推荐；支持平台适配层（可接入真实商品/优惠接口）。

## 环境准备（未安装 Node.js / npm 时）

本 Demo 需要 **Node.js**（自带 npm）。Windows 下安装方式：

1. **官网安装（推荐）**
   - 打开 [Node.js 官网](https://nodejs.org/)，下载 **LTS** 版本（.msi）。
   - 双击安装，一路「下一步」，勾选 **Add to PATH**。
   - 安装完成后**关闭并重新打开**终端（或 Cursor），再执行 `node -v`、`npm -v` 确认。

2. ** winget（若已安装）**
   ```powershell
   winget install OpenJS.NodeJS.LTS
   ```
   安装后同样需**重新打开终端**。

3. **验证**
   ```powershell
   node -v   # 应显示版本号，如 v20.x.x
   npm -v    # 应显示版本号，如 10.x.x
   ```

## 功能说明（App 形态）

- **入口**：支持两种方式——**手动输入**（多行，每行一个商品）与**截图识别购物车**（上传购物车/结算页截图，OCR + LLM 解析为商品列表后填入，可编辑再提交）。
- **多样商品**：目标可为多件商品（每行一个，品牌-商品 或 商品名），报告按整单/购物车生成最优方案与可替换推荐。
- **获取省钱方案**：后端可单次调用 DeepSeek，或开启 `USE_AGENT=1` 使用 Agent+Skill 多步调用（含截图解析 Skill）。
- **报告结构**：最优策略（含详细比价弹窗）、执行步骤、其余优惠方案（标题含最终价）、可替换同品类推荐；查证链接当前为**搜索页**（真实详情页需接入联盟/开放平台 API，见下方文档）。

## 快速运行

```bash
# 安装依赖（若 PowerShell 报「禁止运行脚本」，改用：npm.cmd install）
npm install

# 复制环境变量示例（可选，用于真实 API）
copy .env.example .env

# 编辑 .env，填入 DEEPSEEK_API_KEY（在 https://platform.deepseek.com 申请）

# 启动服务（若 PowerShell 报「禁止运行脚本」，改用下面两种方式之一）
npm start
# 方式一：直接用 node
node server.js
# 方式二：用 npm.cmd 代替 npm
npm.cmd start
```

浏览器打开：**http://localhost:3000**（若 3000 被占用，服务会自动改用 **http://localhost:3001**）

## GitLab 与公网演示

- **推送到 GitLab**：在 GitLab 新建仓库后，本地 `git init` / `git remote add origin <url>`，确认 `.env` 已在 `.gitignore` 中，再 `git push`。
- **公网托管**：可将项目部署到 VPS（Node + pm2 + Nginx）、[Railway](https://railway.app)、[Render](https://render.com)、[Fly.io](https://fly.io) 等，配置 `DEEPSEEK_API_KEY` 等环境变量即可对外演示。详细步骤见 [docs/DEPLOY.md](docs/DEPLOY.md)。

### 若 PowerShell 报「无法加载 npm.ps1，因为在此系统上禁止运行脚本」

系统或组策略限制了 PowerShell 脚本执行。**不改策略**的解决办法：

- **用 node 直接启动**：`node server.js`（推荐）
- **用 npm.cmd**：`npm.cmd start`、`npm.cmd install`
- 或用 **CMD（命令提示符）** 代替 PowerShell 执行上述命令

- 未配置 `DEEPSEEK_API_KEY` 时，仍可运行，报告为本地模拟数据。
- 配置后，报告由 DeepSeek 根据目标商品生成；可选 `USE_AGENT=1` 使用 Agent+Skill 多步调用。

## 项目结构

```
MoneySaver/
├── server.js              # Express，POST /api/savings-report（单次 LLM 或 Agent）
├── agent/
│   └── index.js           # Agent：多步拆分、多次调用（可选 USE_AGENT=1）
├── skills/
│   ├── fetchProductInfo.js    # 获取商品信息（主图、详情页直链）
│   ├── calculateSavings.js    # 省钱方案（单次小 prompt）
│   └── recommendReplacements.js # 可替换推荐（单次小 prompt）
├── services/
│   └── platforms/
│       ├── index.js       # 平台适配层入口
│       └── mock.js        # 模拟商品/价格/详情页（可替换为真实 API）
├── public/
│   └── index.html         # 左右分栏、暖色 UI、弹窗详情、商品卡片带图
├── .env.example
├── package.json
└── README.md
```

## 截图识别购物车（百度版式解析 OCR）

- 入口「截图识别」上传购物车/结算页截图后，后端会调用**百度版式解析 API**（layout-parsing）做 OCR，再将识别文本交给 LLM 解析为商品列表并填入输入框。  
- 在 `.env` 中配置 `BAIDU_LAYOUT_API_URL`、`BAIDU_LAYOUT_TOKEN` 后生效；未配置时使用模拟结果。  
- 接口约定：POST，body 含 `file`（base64）、`fileType: 1`（图片）；返回 `result.layoutParsingResults[].markdown.text`。

## Agent + Skill（多步调用，减轻单次推理慢）

- 设置 `USE_AGENT=1` 后，报告由 **Agent** 分步执行：  
  1. 平台适配层获取目标商品信息（主图、各平台链接）  
  2. Skill：计算省钱方案（单次较小 LLM）  
  3. Skill：推荐可替换商品（单次较小 LLM）  
- 截图识别为独立 Skill（`skills/parseCartFromImage.js`），调用百度 OCR 后由 LLM 解析为商品列表。  
- 每步独立调用，避免单次大 prompt 耗时长。

## 平台适配层与真实接口

- 当前 `services/platforms/mock.js` 返回**模拟**商品信息与**模拟详情页 URL**。  
- **查证链接**：报告中的「京东商品页 / 淘宝商品页 / 拼多多商品页」会尽量使用**商品详情页直链**（需平台 API 返回 itemId/skuId 后拼出）；未接入真实 API 时仍为搜索页或 mock 链接。  
- **接入真实、实时商品与优惠**：需申请各平台开放能力（如京东联盟、淘宝开放平台、拼多多联盟），在 `services/platforms/` 下实现 `jd.js`、`taobao.js`、`pdd.js`，按接口返回 `detailUrl`（商品详情页）、`image`、`price`、优惠信息等，并在入口中按环境或配置切换 mock/真实实现。

本仓库为**演示与架构参考**；真实电商数据与优惠需自行申请平台 API 并实现适配器。

## 各平台优惠规则与真实接口（重要）

市面上**没有通用接口**可获取各平台满减规则；既要实时、全面又真实，需要组合使用联盟 API（商品/价格/详情页）+ 自建规则库或爬取。**查证链接**当前仅使用搜索页，避免假详情页 404/售罄；接入京东联盟/淘宝开放平台/拼多多联盟后可改为真实商品详情页。  
详见：**[docs/PLATFORM_RULES.md](docs/PLATFORM_RULES.md)**。

## Web 内网验证（手机与电脑同 WiFi）

1. 电脑运行：`node server.js`（或 `npm start`）。  
2. 查电脑局域网 IP（Windows：`ipconfig`，Mac：`ifconfig`）。  
3. 手机连同一 WiFi，Safari 打开：`http://<电脑IP>:3000`（如 `http://192.168.1.100:3000`）。  
4. 可「添加到主屏幕」当入口；支持手动输入多样商品与截图识别购物车（需已配置百度 OCR）。

## 在苹果手机（iPhone）上部署与测试

- **Web 形式**：手机与电脑同 WiFi 时，用 Safari 打开 `http://<电脑IP>:3000`，或把服务部署到公网后手机访问；可将页面「添加到主屏幕」当 App 入口。
- **打包成 iOS App**：需 Mac + Xcode + Apple 开发者账号（免费可短期真机测试，长期/TestFlight 需付费）；可用 Capacitor 将当前前端包成 WebView App。  
详见：**[docs/DEPLOY_IOS.md](docs/DEPLOY_IOS.md)**。
