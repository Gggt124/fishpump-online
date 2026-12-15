#!/usr/bin/env bash
# Build the app and put it on the LAN test host next to ThingsBoard.
#   bash deploy/deploy.sh            (from frontend-app/, host defaults to the ssh alias "copter")
#   FP_HOST=user@host bash deploy/deploy.sh
set -euo pipefail
cd "$(dirname "$0")/.."
host="${FP_HOST:-copter}"
dir="infra/fishpump-app"

npm run build
ssh "$host" "mkdir -p ~/$dir && rm -rf ~/$dir/dist.new"
scp -q deploy/nginx.conf deploy/docker-compose.yml "$host:$dir/"
scp -q -r dist "$host:$dir/dist.new"
# swap the folder, then restart: the container holds the old folder until it restarts
ssh "$host" "cd ~/$dir && chmod -R a+rX dist.new && rm -rf dist.old && { [ -d dist ] && mv dist dist.old || true; } && mv dist.new dist && docker compose up -d && docker restart fishpump-app >/dev/null && rm -rf dist.old"
echo "deployed to $(ssh -G "$host" | awk '/^hostname /{print $2}'), port ${APP_PORT:-80}"
