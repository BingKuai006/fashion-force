#!/usr/bin/env bash
set -euo pipefail

APP_DIR="${APP_DIR:-/home/admin/fashion-force}"
SERVER_IP="${SERVER_IP:-$(curl -s ifconfig.me 2>/dev/null || echo 'your-server-ip')}"
NGINX_CONF_DIR="${NGINX_CONF_DIR:-/etc/nginx/conf.d}"
SITE_CONF="${NGINX_CONF_DIR}/fashion-force.conf"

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

# 检查是否为 root
if [ "$(id -u)" -ne 0 ]; then
    die "请使用 root 权限执行此脚本：sudo bash $0"
fi

# 检查 Nginx
if ! command -v nginx >/dev/null 2>&1; then
    die "未检测到 Nginx，请先安装 Nginx：yum install -y nginx 或 apt install -y nginx"
fi

# 检查前端目录
if [ ! -d "${APP_DIR}/frontend/dist" ]; then
    die "前端构建目录不存在：${APP_DIR}/frontend/dist。请先执行 bash scripts/deploy.sh"
fi

log "开始配置系统 Nginx..."

# 备份已有配置
if [ -f "$SITE_CONF" ]; then
    warn "检测到已有配置：$SITE_CONF"
    read -p "是否覆盖？(y/N) " -n 1 -r
    echo
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        die "已取消配置"
    fi
    mv "$SITE_CONF" "${SITE_CONF}.bak.$(date +%Y%m%d%H%M%S)"
    log "已备份旧配置到：${SITE_CONF}.bak"
fi

# 写入 Nginx 站点配置
cat > "$SITE_CONF" <<EOF
server {
    listen 80;
    server_name ${SERVER_IP};

    root ${APP_DIR}/frontend/dist;
    index index.html;

    # SPA 路由支持
    location / {
        try_files \$uri \$uri/ /index.html;
    }

    # 后端 API 反向代理
    location /api/ {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;

        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;

        client_max_body_size 100M;

        proxy_connect_timeout 300s;
        proxy_send_timeout 300s;
        proxy_read_timeout 600s;
    }

    # 静态资源缓存
    location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2)$ {
        expires 7d;
        add_header Cache-Control "public, immutable";
    }
}
EOF

log "已写入配置：$SITE_CONF"

# 测试配置
log "测试 Nginx 配置语法..."
nginx -t

# 重载 Nginx
log "重载 Nginx 配置..."
systemctl reload nginx

cat <<EOF

=========================================
✅ Nginx 配置完成
=========================================

站点配置文件：$SITE_CONF
前端目录：${APP_DIR}/frontend/dist
后端代理：127.0.0.1:3000

访问地址：
   http://${SERVER_IP}

常用命令：
   nginx -t              # 测试配置
   systemctl restart nginx  # 重启 Nginx
   tail -f /var/log/nginx/error.log  # 查看错误日志

如果需要配置 HTTPS，建议使用 certbot：
   certbot --nginx -d your-domain.com
EOF
