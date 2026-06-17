# 宝塔 Linux 部署脚本 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为 Fashion Force 增加宝塔 Linux 面板可用的首次部署脚本、更新脚本、Nginx 配置片段和部署说明。

**Architecture:** 部署脚本只负责项目内部的依赖安装、构建、环境变量校验、静态目录权限设置和 PM2 后端进程管理。宝塔 Nginx 仍由用户在面板中管理，仓库只提供可粘贴到宝塔站点 `server { ... }` 内部的 `location` 配置片段，避免脚本直接改写宝塔配置。

**Tech Stack:** Bash、Git、Node.js 20+、npm、PM2、宝塔 Linux 面板、Nginx、React/Vite 静态构建、Express/TypeScript 后端构建。

---

## File Structure

- Create: `scripts/deploy.sh`
  - 首次部署脚本，在 `/home/admin/fashion-force` 项目目录内运行。
  - 检查基础命令、Node.js 版本、PM2、`server/.env.production`。
  - 安装依赖、构建前后端、设置前端静态目录权限、启动或重启 PM2。
- Create: `scripts/update.sh`
  - 后续更新脚本，在 `/home/admin/fashion-force` 项目目录内运行。
  - 执行 `git pull --ff-only origin main`，再重新构建并重启 PM2。
- Create: `deploy/bt-nginx.conf`
  - 宝塔站点 Nginx 配置片段，只包含 `location` 块，不包含完整 `server {}`。
- Create: `DEPLOY.md`
  - 面向用户的宝塔部署说明，覆盖首次部署、填写 API Key、宝塔站点配置、更新和排障。

---

### Task 1: 创建宝塔 Nginx 配置片段

**Files:**
- Create: `deploy/bt-nginx.conf`

- [ ] **Step 1: Create `deploy/bt-nginx.conf`**

Create `deploy/bt-nginx.conf` with this content:

```nginx
# Fashion Force 宝塔 Nginx 配置片段
# 使用方式：
# 1. 在宝塔面板进入：网站 → 目标站点 → 设置 → 配置文件。
# 2. 将本文件内容粘贴到已有的 server { ... } 内部。
# 3. 如果配置文件里已经有 location / { ... }，请用下面的 location / 替换原有块。
# 4. 不要额外粘贴 server { }。

location / {
    try_files $uri $uri/ /index.html;
}

location /api/ {
    proxy_pass http://127.0.0.1:3000;
    proxy_http_version 1.1;

    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;

    client_max_body_size 100M;

    proxy_connect_timeout 300s;
    proxy_send_timeout 300s;
    proxy_read_timeout 600s;
}
```

- [ ] **Step 2: Commit Task 1**

Run:

```bash
git add deploy/bt-nginx.conf
git commit -m "chore: add baota nginx snippet"
```

Expected: commit succeeds with `deploy/bt-nginx.conf` added.

---

### Task 2: 创建首次部署脚本

**Files:**
- Create: `scripts/deploy.sh`

- [ ] **Step 1: Create `scripts/deploy.sh`**

Create `scripts/deploy.sh` with this content:

```bash
#!/usr/bin/env bash
set -euo pipefail

APP_DIR="${APP_DIR:-/home/admin/fashion-force}"
PM2_NAME="${PM2_NAME:-fashion-force-api}"
MIN_NODE_MAJOR="${MIN_NODE_MAJOR:-20}"
PLACEHOLDER_KEY="请填写你的DashScope API Key"

log() {
  printf '\n\033[1;32m%s\033[0m\n' "$1"
}

warn() {
  printf '\n\033[1;33m%s\033[0m\n' "$1"
}

die() {
  printf '\n\033[1;31m错误：%s\033[0m\n' "$1" >&2
  exit 1
}

require_command() {
  local command_name="$1"
  if ! command -v "$command_name" >/dev/null 2>&1; then
    die "未找到命令：$command_name。请先在宝塔软件商店或服务器终端安装。"
  fi
}

ensure_project_root() {
  if [ ! -d "$APP_DIR" ]; then
    die "项目目录不存在：$APP_DIR。请先执行：cd /home/admin && git clone https://github.com/BingKuai006/fashion-force.git fashion-force"
  fi

  cd "$APP_DIR"

  if [ ! -f "server/package.json" ] || [ ! -f "frontend/package.json" ]; then
    die "当前目录不是 Fashion Force 项目根目录：$APP_DIR"
  fi
}

check_node_version() {
  local node_version
  local node_major

  node_version="$(node -v | sed 's/^v//')"
  node_major="${node_version%%.*}"

  if [ "$node_major" -lt "$MIN_NODE_MAJOR" ]; then
    die "当前 Node.js 版本为 v$node_version，项目要求 Node.js $MIN_NODE_MAJOR 或更高版本。推荐在宝塔安装 Node.js 22 LTS。"
  fi

  log "Node.js 版本检查通过：v$node_version"
}

ensure_pm2() {
  if command -v pm2 >/dev/null 2>&1; then
    log "PM2 已安装：$(pm2 -v)"
    return
  fi

  warn "未检测到 PM2，正在尝试全局安装 PM2..."
  npm install -g pm2

  if ! command -v pm2 >/dev/null 2>&1; then
    die "PM2 安装失败。请手动执行：npm install -g pm2"
  fi
}

has_valid_dashscope_key() {
  local env_file="$APP_DIR/server/.env.production"
  local value

  while IFS='=' read -r key value; do
    case "$key" in
      DASHSCOPE_API_KEY|DASHSCOPE_API_KEY_[0-9]*)
        value="${value%\"}"
        value="${value#\"}"
        value="${value%\'}"
        value="${value#\'}"
        if [ -n "$value" ] && [ "$value" != "$PLACEHOLDER_KEY" ]; then
          return 0
        fi
        ;;
    esac
  done < "$env_file"

  return 1
}

ensure_env_file() {
  local env_file="$APP_DIR/server/.env.production"

  if [ ! -f "$env_file" ]; then
    cat > "$env_file" <<EOF
NODE_ENV=production
PORT=3000
DASHSCOPE_API_KEY=$PLACEHOLDER_KEY
EOF
    warn "已生成环境变量模板：$env_file"
    warn "请先填写 DASHSCOPE_API_KEY，然后重新执行：bash scripts/deploy.sh"
    exit 1
  fi

  if ! has_valid_dashscope_key; then
    die "server/.env.production 中没有有效的 DASHSCOPE_API_KEY。请填写后重新执行：bash scripts/deploy.sh"
  fi

  log "环境变量检查通过：server/.env.production"
}

build_server() {
  log "安装并构建后端..."
  cd "$APP_DIR/server"
  npm ci
  npm run build
}

build_frontend() {
  log "安装并构建前端..."
  cd "$APP_DIR/frontend"
  npm ci
  npm run build
}

set_static_permissions() {
  log "设置前端静态文件读取权限..."

  chmod o+x /home 2>/dev/null || warn "无法修改 /home 权限，通常可以忽略；如果页面 403，请检查目录权限。"
  chmod o+x /home/admin 2>/dev/null || warn "无法修改 /home/admin 权限；如果页面 403，请检查目录权限。"
  chmod o+x "$APP_DIR" 2>/dev/null || warn "无法修改 $APP_DIR 权限；如果页面 403，请检查目录权限。"
  chmod o+x "$APP_DIR/frontend" 2>/dev/null || warn "无法修改 $APP_DIR/frontend 权限；如果页面 403，请检查目录权限。"
  chmod -R o+rX "$APP_DIR/frontend/dist" 2>/dev/null || warn "无法修改 frontend/dist 权限；如果页面 403，请检查目录权限。"
}

start_or_restart_pm2() {
  log "启动或重启后端 PM2 进程：$PM2_NAME"
  cd "$APP_DIR/server"

  if pm2 describe "$PM2_NAME" >/dev/null 2>&1; then
    pm2 restart "$PM2_NAME"
  else
    pm2 start npm --name "$PM2_NAME" -- start
  fi

  pm2 save
}

print_next_steps() {
  cat <<EOF

=========================================
Fashion Force 部署脚本执行完成
=========================================

下一步请在宝塔面板中配置网站：

1. 网站目录填写：
   $APP_DIR/frontend/dist

2. 网站类型选择：
   纯静态

3. 将 deploy/bt-nginx.conf 的内容粘贴到宝塔站点 Nginx 配置的 server { ... } 内部。

4. 访问：
   http://服务器公网IP

常用排查命令：
   pm2 status
   pm2 logs $PM2_NAME

EOF
}

main() {
  log "开始部署 Fashion Force..."
  ensure_project_root
  require_command git
  require_command node
  require_command npm
  check_node_version
  ensure_pm2
  ensure_env_file
  build_server
  build_frontend
  set_static_permissions
  start_or_restart_pm2
  print_next_steps
}

main "$@"
```

- [ ] **Step 2: Make `scripts/deploy.sh` executable**

Run:

```bash
chmod +x scripts/deploy.sh
```

Expected: command succeeds.

- [ ] **Step 3: Verify shell syntax**

Run:

```bash
bash -n scripts/deploy.sh
```

Expected: no output and exit code 0.

- [ ] **Step 4: Commit Task 2**

Run:

```bash
git add scripts/deploy.sh
git commit -m "chore: add baota deploy script"
```

Expected: commit succeeds with `scripts/deploy.sh` added.

---

### Task 3: 创建更新部署脚本

**Files:**
- Create: `scripts/update.sh`

- [ ] **Step 1: Create `scripts/update.sh`**

Create `scripts/update.sh` with this content:

```bash
#!/usr/bin/env bash
set -euo pipefail

APP_DIR="${APP_DIR:-/home/admin/fashion-force}"
PM2_NAME="${PM2_NAME:-fashion-force-api}"
MIN_NODE_MAJOR="${MIN_NODE_MAJOR:-20}"
PLACEHOLDER_KEY="请填写你的DashScope API Key"

log() {
  printf '\n\033[1;32m%s\033[0m\n' "$1"
}

warn() {
  printf '\n\033[1;33m%s\033[0m\n' "$1"
}

die() {
  printf '\n\033[1;31m错误：%s\033[0m\n' "$1" >&2
  exit 1
}

require_command() {
  local command_name="$1"
  if ! command -v "$command_name" >/dev/null 2>&1; then
    die "未找到命令：$command_name。请先在宝塔软件商店或服务器终端安装。"
  fi
}

ensure_project_root() {
  if [ ! -d "$APP_DIR" ]; then
    die "项目目录不存在：$APP_DIR"
  fi

  cd "$APP_DIR"

  if [ ! -f "server/package.json" ] || [ ! -f "frontend/package.json" ]; then
    die "当前目录不是 Fashion Force 项目根目录：$APP_DIR"
  fi
}

check_node_version() {
  local node_version
  local node_major

  node_version="$(node -v | sed 's/^v//')"
  node_major="${node_version%%.*}"

  if [ "$node_major" -lt "$MIN_NODE_MAJOR" ]; then
    die "当前 Node.js 版本为 v$node_version，项目要求 Node.js $MIN_NODE_MAJOR 或更高版本。推荐在宝塔安装 Node.js 22 LTS。"
  fi

  log "Node.js 版本检查通过：v$node_version"
}

has_valid_dashscope_key() {
  local env_file="$APP_DIR/server/.env.production"
  local value

  while IFS='=' read -r key value; do
    case "$key" in
      DASHSCOPE_API_KEY|DASHSCOPE_API_KEY_[0-9]*)
        value="${value%\"}"
        value="${value#\"}"
        value="${value%\'}"
        value="${value#\'}"
        if [ -n "$value" ] && [ "$value" != "$PLACEHOLDER_KEY" ]; then
          return 0
        fi
        ;;
    esac
  done < "$env_file"

  return 1
}

ensure_env_file() {
  local env_file="$APP_DIR/server/.env.production"

  if [ ! -f "$env_file" ]; then
    die "缺少 server/.env.production。请先执行首次部署脚本：bash scripts/deploy.sh"
  fi

  if ! has_valid_dashscope_key; then
    die "server/.env.production 中没有有效的 DASHSCOPE_API_KEY。请填写后重新执行：bash scripts/update.sh"
  fi

  log "环境变量检查通过：server/.env.production"
}

update_code() {
  local current_branch

  current_branch="$(git rev-parse --abbrev-ref HEAD)"
  if [ "$current_branch" != "main" ]; then
    die "当前分支是 $current_branch，不是 main。请先切换到 main 后再更新。"
  fi

  log "拉取 GitHub 最新代码..."
  git pull --ff-only origin main
}

build_server() {
  log "安装并构建后端..."
  cd "$APP_DIR/server"
  npm ci
  npm run build
}

build_frontend() {
  log "安装并构建前端..."
  cd "$APP_DIR/frontend"
  npm ci
  npm run build
}

set_static_permissions() {
  log "设置前端静态文件读取权限..."

  chmod o+x /home 2>/dev/null || warn "无法修改 /home 权限，通常可以忽略；如果页面 403，请检查目录权限。"
  chmod o+x /home/admin 2>/dev/null || warn "无法修改 /home/admin 权限；如果页面 403，请检查目录权限。"
  chmod o+x "$APP_DIR" 2>/dev/null || warn "无法修改 $APP_DIR 权限；如果页面 403，请检查目录权限。"
  chmod o+x "$APP_DIR/frontend" 2>/dev/null || warn "无法修改 $APP_DIR/frontend 权限；如果页面 403，请检查目录权限。"
  chmod -R o+rX "$APP_DIR/frontend/dist" 2>/dev/null || warn "无法修改 frontend/dist 权限；如果页面 403，请检查目录权限。"
}

restart_pm2() {
  log "重启后端 PM2 进程：$PM2_NAME"
  cd "$APP_DIR/server"

  if pm2 describe "$PM2_NAME" >/dev/null 2>&1; then
    pm2 restart "$PM2_NAME"
  else
    warn "PM2 进程不存在，正在重新启动：$PM2_NAME"
    pm2 start npm --name "$PM2_NAME" -- start
  fi

  pm2 save
}

print_done() {
  cat <<EOF

=========================================
Fashion Force 更新完成
=========================================

访问：
   http://服务器公网IP

常用排查命令：
   pm2 status
   pm2 logs $PM2_NAME

EOF
}

main() {
  log "开始更新 Fashion Force..."
  ensure_project_root
  require_command git
  require_command node
  require_command npm
  require_command pm2
  check_node_version
  ensure_env_file
  update_code
  build_server
  build_frontend
  set_static_permissions
  restart_pm2
  print_done
}

main "$@"
```

- [ ] **Step 2: Make `scripts/update.sh` executable**

Run:

```bash
chmod +x scripts/update.sh
```

Expected: command succeeds.

- [ ] **Step 3: Verify shell syntax**

Run:

```bash
bash -n scripts/update.sh
```

Expected: no output and exit code 0.

- [ ] **Step 4: Commit Task 3**

Run:

```bash
git add scripts/update.sh
git commit -m "chore: add baota update script"
```

Expected: commit succeeds with `scripts/update.sh` added.

---

### Task 4: 创建宝塔部署说明

**Files:**
- Create: `DEPLOY.md`

- [ ] **Step 1: Create `DEPLOY.md`**

Create `DEPLOY.md` with this content:

```markdown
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
```

- [ ] **Step 2: Commit Task 4**

Run:

```bash
git add DEPLOY.md
git commit -m "docs: add baota deployment guide"
```

Expected: commit succeeds with `DEPLOY.md` added.

---

### Task 5: 最终验证

**Files:**
- Verify: `scripts/deploy.sh`
- Verify: `scripts/update.sh`
- Verify: `deploy/bt-nginx.conf`
- Verify: `DEPLOY.md`

- [ ] **Step 1: Verify shell syntax**

Run:

```bash
bash -n scripts/deploy.sh
bash -n scripts/update.sh
```

Expected: both commands produce no output and exit code 0.

- [ ] **Step 2: Verify Nginx snippet shape**

Run:

```bash
python - <<'PY'
from pathlib import Path
content = Path('deploy/bt-nginx.conf').read_text(encoding='utf-8')
assert 'server {' not in content
assert 'location / {' in content
assert 'location /api/ {' in content
assert 'proxy_pass http://127.0.0.1:3000;' in content
assert 'client_max_body_size 100M;' in content
print('bt-nginx.conf ok')
PY
```

Expected output:

```text
bt-nginx.conf ok
```

- [ ] **Step 3: Verify deployment guide paths**

Run:

```bash
python - <<'PY'
from pathlib import Path
content = Path('DEPLOY.md').read_text(encoding='utf-8')
assert '/home/admin/fashion-force' in content
assert '/www/wwwroot' not in content
assert 'https://github.com/BingKuai006/fashion-force' in content
assert 'bash scripts/deploy.sh' in content
assert 'bash scripts/update.sh' in content
print('DEPLOY.md ok')
PY
```

Expected output:

```text
DEPLOY.md ok
```

- [ ] **Step 4: Verify backend build**

Run:

```bash
cd server
npm run build
```

Expected: TypeScript build completes successfully.

- [ ] **Step 5: Verify frontend build**

Run:

```bash
cd frontend
npm run build
```

Expected: Vite production build completes successfully.

- [ ] **Step 6: Final commit if validation changed files**

Run:

```bash
git status --short
```

Expected: working tree is clean. If validation caused file changes, inspect them and commit only intentional changes.

---

## Self-Review

- Spec coverage: The plan creates the two scripts, Nginx snippet and `DEPLOY.md`; it covers `/home/admin/fashion-force`, GitHub clone, Node.js 20+ check, `.env.production` validation, PM2 management, safe `git pull --ff-only`, static permissions and宝塔 manual Nginx configuration.
- Placeholder scan: The plan contains no `TBD`, no unresolved `TODO`, and every file creation task includes complete file content.
- Type and name consistency: PM2 process name is consistently `fashion-force-api`; deployment directory is consistently `/home/admin/fashion-force`; Nginx proxy target is consistently `127.0.0.1:3000`.
