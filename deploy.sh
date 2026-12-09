#!/bin/bash
# Board Game Club — 一键部署脚本 (VPS)
# 在全新 Ubuntu/Debian VPS 上执行：
#   curl -fsSL https://raw.githubusercontent.com/你的仓库/deploy.sh | bash
# 或手动: bash deploy.sh
set -e

DOMAIN=${1:-}
REPO_URL=${2:-}

echo "=== 桌游会所 VPS 部署 ==="

# 1. 安装 Docker
if ! command -v docker &> /dev/null; then
  echo ">>> 安装 Docker..."
  curl -fsSL https://get.docker.com | sh
  systemctl enable --now docker
fi

if ! docker compose version &> /dev/null; then
  echo ">>> 安装 docker compose 插件..."
  apt-get update -qq && apt-get install -y -qq docker-compose-plugin
fi

# 2. 克隆项目（如果当前目录没有 docker-compose.yml）
if [ ! -f docker-compose.yml ]; then
  if [ -z "$REPO_URL" ]; then
    echo "请提供项目 git 地址，或手动把项目文件上传到当前目录"
    exit 1
  fi
  echo ">>> 克隆项目..."
  git clone "$REPO_URL" /opt/boardgame
  cd /opt/boardgame
fi

# 3. 构建并启动
echo ">>> 构建镜像..."
docker compose build

echo ">>> 启动服务..."
docker compose up -d

# 4. 等待启动
sleep 3
if curl -sf http://localhost:3001/api/auth/session > /dev/null 2>&1; then
  echo "✅ 后端已启动: http://localhost:3001"
else
  echo "⚠️  后端可能未就绪，检查日志: docker compose logs"
fi

# 5. HTTPS 设置（如果提供了域名）
if [ -n "$DOMAIN" ]; then
  echo ""
  echo ">>> 配置 HTTPS for $DOMAIN ..."
  apt-get install -y -qq nginx certbot python3-certbot-nginx

  # 生成临时 Nginx 配置
  cat > /etc/nginx/sites-available/$DOMAIN << NGINXEOF
server {
    listen 80;
    server_name $DOMAIN;

    location / {
        proxy_pass http://127.0.0.1:3001;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }

    location /ws {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host \$host;
        proxy_read_timeout 86400;
    }
}
NGINXEOF

  ln -sf /etc/nginx/sites-available/$DOMAIN /etc/nginx/sites-enabled/
  rm -f /etc/nginx/sites-enabled/default
  nginx -t && systemctl reload nginx

  # 签发 SSL 证书
  certbot --nginx -d "$DOMAIN" --non-agree-tos --register-unsafely-without-email -y

  echo ""
  echo "✅ 部署完成！"
  echo "   访问地址: https://$DOMAIN"
else
  echo ""
  echo "✅ 部署完成！（HTTP 模式）"
  echo "   本机访问: http://localhost:3001"
  echo "   外部访问: http://你的VPS公网IP:3001"
  echo ""
  echo "   要启用 HTTPS，重新运行:"
  echo "   bash deploy.sh your-domain.com"
fi

echo ""
echo "可用账号（密码 123456）: alice bob charlie diana eve frank grace henry"
echo "管理命令:"
echo "  查看日志: docker compose logs -f"
echo "  重启:     docker compose restart"
echo "  停止:     docker compose down"
