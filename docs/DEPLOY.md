# 省钱官 DealMaster AI - 公网部署与 GitLab

## 本地启动并对外访问（给朋友演示）

在**本机**运行服务时，用内网穿透把本地端口暴露到公网，朋友即可通过链接访问。

1. **启动服务**（一个终端）
   ```bash
   cd d:\MoneySaver
   npm start
   ```
   看到 `DealMaster 演示服务: http://localhost:3000`（或 3001）即表示已启动。

2. **开隧道获得公网链接**（再开一个终端）
   ```bash
   cd d:\MoneySaver
   npm run tunnel
   ```
   会输出类似：`your url is: https://xxx-xxx-xxx.loca.lt`  
   **把该链接发给朋友**即可访问（首次打开 loca.lt 可能提示输入本机 IP，按提示点按钮即可）。

   - 若服务跑在 **3001** 端口，请执行：`npx localtunnel --port 3001`
   - 若希望固定子域名或更稳定，可安装 [ngrok](https://ngrok.com)：`ngrok http 3000`

3. **注意**
   - 本机不要关机和休眠，且两个终端都要保持运行。
   - `.env` 中的 `DEEPSEEK_API_KEY` 等已配置好即可正常使用。

---

## 推送到 GitLab

1. **在 GitLab 创建仓库**
   - 登录 [GitLab](https://gitlab.com)（或自建 GitLab），新建项目（Project），记下仓库地址，例如：`https://gitlab.com/你的用户名/money-saver.git`。

2. **本地初始化并推送**
   ```bash
   cd d:\MoneySaver
   git init
   git add .
   git commit -m "Initial: DealMaster AI demo"
   git remote add origin https://gitlab.com/你的用户名/money-saver.git
   git branch -M main
   git push -u origin main
   ```
   - 若已有 `.git`，只需 `git remote add origin <url>` 和 `git push -u origin main`。
   - 推送前确认 `.env` 已加入 `.gitignore`，不要将 API Key 推上去。

3. **环境变量**
   - 公网部署时在托管平台配置环境变量：`DEEPSEEK_API_KEY`、`BAIDU_LAYOUT_API_URL`、`BAIDU_LAYOUT_TOKEN`（可选）、`USE_AGENT=1`（可选）、`PORT`（可选，默认 3000）。

---

## 公网托管方式

### 方式一：VPS / 云服务器（Node 直接跑）

1. 购买一台 Linux 云主机（阿里云 / 腾讯云 / 搬瓦工等），SSH 登录。
2. 安装 Node.js（LTS）：
   ```bash
   curl -fsSL https://deb.nodesource.com/setup_lts.x | sudo -E bash -
   sudo apt-get install -y nodejs
   ```
3. 克隆仓库并运行：
   ```bash
   git clone https://gitlab.com/你的用户名/money-saver.git
   cd money-saver
   npm install
   echo "DEEPSEEK_API_KEY=你的key" > .env
   PORT=3000 node server.js
   ```
4. 使用 **pm2** 或 **systemd** 做常驻进程；用 **Nginx** 做反向代理并配置 HTTPS（Let’s Encrypt）。
5. 防火墙放行 80/443（或你用的端口）。

### 方式二：Railway

1. 打开 [Railway](https://railway.app)，用 GitHub/GitLab 登录。
2. **New Project** → **Deploy from Git repo**，选择你的 GitLab 仓库（需先连接 GitLab）。
3. 在项目 **Variables** 里添加：`DEEPSEEK_API_KEY`、`USE_AGENT=1`（可选）、`PORT`（Railway 一般自动提供）。
4. 部署完成后会得到一个公网 URL，例如 `https://xxx.railway.app`，可分享给朋友演示。

### 方式三：Render

1. 打开 [Render](https://render.com)，注册并连接 GitLab。
2. **New** → **Web Service**，选择你的仓库。
3. 配置：
   - **Build Command**: `npm install`
   - **Start Command**: `node server.js`
   - **Environment**: 添加 `DEEPSEEK_API_KEY`、`USE_AGENT`、`PORT` 等。
4. 部署后得到 `https://xxx.onrender.com`，可做演示。

### 方式四：Fly.io

1. 安装 [flyctl](https://fly.io/docs/hands-on/install-flyctl/) 并登录。
2. 在项目根目录执行：
   ```bash
   fly launch
   ```
   按提示选区域、应用名；若提示 Dockerfile，可先选 **Dockerfile** 或使用 **Node** 方案（需 `fly.toml` + 启动命令）。
3. 设置密钥：
   ```bash
   fly secrets set DEEPSEEK_API_KEY=你的key
   fly secrets set USE_AGENT=1
   ```
4. 部署：`fly deploy`，得到 `https://xxx.fly.dev`。

---

## 演示分享注意

- **不要**把 `.env` 或 API Key 提交到 GitLab。
- 公网演示时建议使用**只读/演示用**的 API Key，并设置用量上限。
- 若使用 Nginx 反向代理，可配置 `proxy_read_timeout` 调大，避免长耗时请求（如 Agent 多步）被中断。
