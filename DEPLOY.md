# Fashion Force 宝塔 Linux 部署说明

本文档适用于：阿里云轻量应用服务器 + 宝塔 Linux 面板 + 服务器公网 IP 访问。

部署后的结构：

```text
/home/admin/fashion-force/
├── frontend/
│   └── dist/              # 宝塔 Nginx 网站目录
├── server/
│   ├── dist/              # 后端 TypeScript 构建产物
│   ├── .env.production    # 生产环境变量，不提交到 Git
│   └── uploads/           # 临时上传目录
├── scripts/
│   ├── deploy.sh          # 首次部署脚本
│   └── update.sh          # 后续更新脚本
└── deploy/
    └── bt-nginx.conf      # 宝塔 Nginx 配置片段
```

## 1. 准备服务器环境

在宝塔面板或服务器终端确认已安装：

- Git
- Node.js 20 或更高版本，推荐 Node.js 22 LTS
- npm
- Nginx

在终端检查：

```bash
git --version
node -v
npm -v
```

如果没有 PM2，部署脚本会尝试自动安装：

```bash
npm install -g pm2
```

## 2. 拉取项目代码

进入 `/home/admin`：

```bash
cd /home/admin
```

从 GitHub 拉取项目：

```bash
git clone https://github.com/BingKuai006/fashion-force.git fashion-force
```

进入项目目录：

```bash
cd /home/admin/fashion-force
```

## 3. 执行首次部署脚本

运行：

```bash
bash scripts/deploy.sh
```

第一次运行时，如果 `server/.env.production` 不存在，脚本会自动生成模板并停止。

编辑环境变量文件：

```bash
nano server/.env.production
```

填写你的 DashScope API Key：

```env
NODE_ENV=production
PORT=3000
DASHSCOPE_API_KEY=你的DashScope API Key
```

保存后再次执行：

```bash
bash scripts/deploy.sh
```

部署脚本会完成：

- 安装后端依赖
- 构建后端 `server/dist`
- 安装前端依赖
- 构建前端 `frontend/dist`
- 设置前端静态目录读取权限
- 使用 PM2 启动后端 `fashion-force-api`

## 4. 宝塔创建网站

在宝塔面板中操作：

1. 打开「网站」。
2. 点击「添加站点」。
3. 域名处先填写服务器公网 IP。
4. 网站目录填写：

   ```text
   /home/admin/fashion-force/frontend/dist
   ```

5. PHP 版本选择「纯静态」。
6. 提交创建。

如果宝塔不允许直接使用 IP 创建站点，可以先使用宝塔默认站点或任意临时域名创建站点，然后把网站目录改为上面的 `frontend/dist`。

## 5. 配置宝塔 Nginx

打开：

```text
网站 → 目标站点 → 设置 → 配置文件
```

打开项目中的配置片段：

```bash
cat /home/admin/fashion-force/deploy/bt-nginx.conf
```

将输出内容粘贴到宝塔站点配置的 `server { ... }` 内部。

注意：

- 不要额外粘贴 `server {}`。
- 如果原配置里已经有 `location / { ... }`，请用 `deploy/bt-nginx.conf` 里的 `location /` 替换原有块。
- `/api/` 代理必须保留，它会把后端请求转发到 `127.0.0.1:3000`。

保存配置后，在宝塔中重载 Nginx。

## 6. 放行端口

阿里云轻量应用服务器防火墙和宝塔防火墙需要放行：

- 80：HTTP 访问
- 443：以后配置 HTTPS 时使用
- 22：SSH 远程登录

后端端口 `3000` 不需要公网放行，只由本机 Nginx 代理访问。

## 7. 验证部署

浏览器访问：

```text
http://服务器公网IP
```

检查后端 PM2 状态：

```bash
pm2 status
```

查看后端日志：

```bash
pm2 logs fashion-force-api
```

如果页面能打开，且调用 AI 功能时后端日志正常，部署完成。

## 8. 后续一键更新

当 GitHub 仓库有新代码后，在服务器执行：

```bash
cd /home/admin/fashion-force
bash scripts/update.sh
```

更新脚本会执行：

- `git pull --ff-only origin main`
- 重新安装后端依赖并构建
- 重新安装前端依赖并构建
- 重启 PM2 后端进程
- 重新设置前端静态目录读取权限

## 9. 常见问题

### 页面 403 Forbidden

通常是网站目录或权限问题。

确认宝塔网站目录为：

```text
/home/admin/fashion-force/frontend/dist
```

重新执行：

```bash
cd /home/admin/fashion-force
bash scripts/deploy.sh
```

### 页面 502 Bad Gateway

通常是后端没有启动。

检查：

```bash
pm2 status
pm2 logs fashion-force-api
```

重启：

```bash
cd /home/admin/fashion-force/server
pm2 restart fashion-force-api
```

### 上传时报 413 Request Entity Too Large

确认宝塔 Nginx 配置中包含：

```nginx
client_max_body_size 100M;
```

保存后重载 Nginx。

### AI 功能失败

检查 API Key：

```bash
cd /home/admin/fashion-force
nano server/.env.production
```

确认包含有效值：

```env
DASHSCOPE_API_KEY=你的DashScope API Key
```

然后重启后端：

```bash
pm2 restart fashion-force-api
```

### 更新脚本提示不能快进

`update.sh` 使用安全更新：

```bash
git pull --ff-only origin main
```

如果服务器上有本地改动或分支不一致，脚本会停止。请先处理本地改动，再重新执行更新脚本。

## 10. 宝塔不可用时的替代方案

如果宝塔面板异常或不想使用宝塔，可以直接用系统 Nginx 一键配置：

```bash
sudo bash deploy/setup-system-nginx.sh
```

脚本会自动：
- 检测服务器公网 IP
- 创建 `/etc/nginx/conf.d/fashion-force.conf`
- 配置前端静态目录和后端 `/api/` 反向代理
- 测试并重载 Nginx 配置

配置完成后直接访问服务器公网 IP 即可。
