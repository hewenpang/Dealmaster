# 推送到 GitLab（首次）

1. **在 GitLab 上创建仓库**
   - 打开 https://gitlab.com 并登录
   - 点击 **New project** → **Create blank project**
   - 填写项目名（如 `money-saver`），可见性选 **Private** 或 **Public**
   - **不要**勾选「Initialize repository with a README」
   - 点击 **Create project**
   - 记下页面上的 **Project URL**，例如：`https://gitlab.com/你的用户名/money-saver.git`

2. **在本地添加远程并推送**（在项目目录 `d:\MoneySaver` 下执行）

   把下面命令里的 `你的GitLab仓库地址` 换成上一步的地址，例如 `https://gitlab.com/你的用户名/money-saver.git`：

   ```powershell
   git remote add origin 你的GitLab仓库地址
   git push -u origin main
   ```

   若提示输入账号密码，请使用 GitLab 的 **用户名** 和 **Personal Access Token**（在 GitLab → Settings → Access Tokens 里创建），不要用登录密码。

3. **推送成功后**
   - 在 GitLab 网页上刷新即可看到代码
   - 之后修改代码可执行：`git add .` → `git commit -m "说明"` → `git push`
