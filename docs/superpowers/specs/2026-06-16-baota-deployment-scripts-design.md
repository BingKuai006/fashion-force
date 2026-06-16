# 宝塔 Linux 一键部署脚本设计

## 目标

为 Fashion Force 增加面向阿里云轻量应用服务器和宝塔 Linux 面板的部署辅助文件，让用户可以在服务器上完成首次部署和后续更新。

部署方案采用：前端 Vite 构建为静态文件，后端 Express/TypeScript 编译后由 PM2 管理，宝塔 Nginx 负责访问前端静态文件并将 `/api/` 反向代理到后端 `127.0.0.1:3000`。

## 范围

新增文件：

```text
scripts/deploy.sh
scripts/update.sh
deploy/bt-nginx.conf
DEPLOY.md
```

不修改现有前端业务代码、后端接口代码、模型调用逻辑或项目运行时配置加载逻辑。

## 部署环境

目标服务器环境：

- 阿里云轻量应用服务器。
- 宝塔 Linux 面板。
- 使用服务器公网 IP 访问，暂不要求域名和 SSL。
- 项目目录固定为 `/home/admin/fashion-force`。
- GitHub 仓库地址为 `https://github.com/BingKuai006/fashion-force`。
- Node.js 版本要求为 20 或更高，推荐 Node.js 22 LTS。
- 后端进程由 PM2 管理，进程名为 `fashion-force-api`。

## 首次部署流程

首次部署文档引导用户先拉取仓库：

```bash
cd /home/admin
git clone https://github.com/BingKuai006/fashion-force.git fashion-force
cd fashion-force
bash scripts/deploy.sh
```

`deploy.sh` 不承担“项目目录不存在时自举下载脚本”的职责。它只在项目根目录中运行，负责检查环境、安装依赖、构建前后端和启动后端。

## `scripts/deploy.sh` 行为

`deploy.sh` 执行以下步骤：

1. 检查当前目录是否为项目根目录，要求存在 `server/package.json` 和 `frontend/package.json`。
2. 检查 `git`、`node`、`npm` 是否存在。
3. 检查 Node.js 主版本是否大于等于 20；不满足时停止并提示用户通过宝塔或终端安装 Node.js 20/22。
4. 检查 `pm2` 是否存在；如果不存在，尝试执行 `npm install -g pm2`。
5. 检查 `server/.env.production`。
6. 如果 `server/.env.production` 不存在，生成模板并退出。
7. 如果 `DASHSCOPE_API_KEY` 为空或仍为占位符，停止并提示用户填写。
8. 执行后端安装和构建：

   ```bash
   cd server
   npm ci
   npm run build
   ```

9. 执行前端安装和构建：

   ```bash
   cd frontend
   npm ci
   npm run build
   ```

10. 设置前端静态目录读取权限，保证宝塔 Nginx 的 `www` 用户可以读取 `frontend/dist`。
11. 在 `server` 目录内启动或重启 PM2 进程。
12. 执行 `pm2 save` 保存进程列表。
13. 输出下一步宝塔面板配置提示。

环境变量模板内容为：

```env
NODE_ENV=production
PORT=3000
DASHSCOPE_API_KEY=请填写你的DashScope API Key
```

## `scripts/update.sh` 行为

`update.sh` 用于后续一键更新，执行以下步骤：

1. 检查当前目录是否为项目根目录。
2. 使用安全的快进更新：

   ```bash
   git pull --ff-only origin main
   ```

3. 检查 `server/.env.production` 是否存在且 API Key 不是占位符。
4. 后端重新安装依赖并构建。
5. 前端重新安装依赖并构建。
6. 重新设置前端静态目录读取权限。
7. 重启 PM2 进程 `fashion-force-api`；如果进程不存在，则在 `server` 目录中启动。
8. 执行 `pm2 save`。

如果服务器目录存在未提交改动、分支不是 `main` 或远端不能快进，脚本停止并提示用户手动处理，不自动合并。

## 宝塔 Nginx 配置

新增 `deploy/bt-nginx.conf`，内容只包含可粘贴到宝塔站点配置 `server { ... }` 内部的 `location` 片段，不包含完整 `server {}` 块。

核心行为：

- `/` 使用前端 SPA 回退到 `index.html`。
- `/api/` 反向代理到 `http://127.0.0.1:3000`。
- 上传大小限制为 `100M`。
- 代理读超时设置为 `600s`，适配视频生成轮询等较长请求。

宝塔网站目录填写：

```text
/home/admin/fashion-force/frontend/dist
```

站点类型选择纯静态。

## 权限处理

由于宝塔 Nginx 通常使用 `www` 用户运行，脚本需要保证它可以穿透 `/home/admin` 并读取前端构建产物。

脚本设置：

```bash
chmod o+x /home
chmod o+x /home/admin
chmod o+x /home/admin/fashion-force
chmod o+x /home/admin/fashion-force/frontend
chmod -R o+rX /home/admin/fashion-force/frontend/dist
```

该权限只允许其他用户穿透目录和读取 `dist` 静态文件，不授予写权限。

## 文档内容

`DEPLOY.md` 包含面向用户的宝塔操作说明：

1. 安装或确认 Node.js 20/22、Git、PM2。
2. 在 `/home/admin` 拉取 GitHub 仓库。
3. 执行 `bash scripts/deploy.sh`。
4. 填写 `server/.env.production` 中的 DashScope API Key。
5. 再次执行部署脚本。
6. 在宝塔中创建纯静态网站。
7. 网站目录填写 `/home/admin/fashion-force/frontend/dist`。
8. 将 `deploy/bt-nginx.conf` 内容粘贴到宝塔站点 Nginx 配置的 `server { ... }` 内部。
9. 检查并重载 Nginx。
10. 访问 `http://服务器公网IP` 验证页面。
11. 使用 `pm2 status` 和 `pm2 logs fashion-force-api` 排查后端。
12. 后续使用 `bash scripts/update.sh` 更新。

## 错误处理

脚本遇到以下情况应停止并输出清晰中文提示：

- 当前目录不是项目根目录。
- 缺少 Git、Node.js 或 npm。
- Node.js 版本低于 20。
- PM2 安装失败。
- `server/.env.production` 不存在。
- DashScope API Key 为空或仍为占位符。
- `npm ci` 失败。
- 前端或后端构建失败。
- `git pull --ff-only origin main` 失败。
- PM2 启动或重启失败。

文档覆盖常见线上问题：

- 页面 403：通常是 Nginx 没有目录读取权限或网站目录填错。
- 页面 502：通常是 PM2 后端未启动或端口不是 3000。
- 上传 413：通常是宝塔 Nginx 配置未包含 `client_max_body_size 100M`。
- AI 功能失败：检查 `server/.env.production` 的 DashScope API Key 和 PM2 日志。

## 测试计划

实现后验证：

- 本地 `bash -n scripts/deploy.sh` 通过。
- 本地 `bash -n scripts/update.sh` 通过。
- 后端 `npm run build` 通过。
- 前端 `npm run build` 通过。
- `deploy/bt-nginx.conf` 不包含完整 `server {}` 块。
- `DEPLOY.md` 中的目录均为 `/home/admin/fashion-force`。
- `DEPLOY.md` 明确说明首次部署、填写 API Key、宝塔配置和后续更新步骤。

## 非目标

本次不做：

- 不自动修改宝塔生成的 Nginx 主配置。
- 不自动重启整个 Nginx 服务。
- 不自动申请 SSL 证书。
- 不自动开放阿里云安全组端口。
- 不引入 Docker 或 Docker Compose。
- 不改变现有 API 路由或前端请求路径。
