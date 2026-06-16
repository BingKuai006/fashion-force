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
        value="${value%$'\r'}"
        value="${value%\"}"
        value="${value#\"}"
        value="${value%\'}"
        value="${value#\'}"
        value="${value#"${value%%[![:space:]]*}"}"
        value="${value%"${value##*[![:space:]]}"}"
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

  if ! git diff --quiet || ! git diff --cached --quiet; then
    die "当前项目存在未提交改动。请先提交、暂存或还原本地改动后再更新。"
  fi

  log "拉取 GitHub 最新代码..."
  git pull --ff-only origin main
}

build_server() {
  log "安装并构建后端..."
  cd "$APP_DIR/server"
  npm ci --include=dev
  npm run build
}

build_frontend() {
  log "安装并构建前端..."
  cd "$APP_DIR/frontend"
  npm ci --include=dev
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
