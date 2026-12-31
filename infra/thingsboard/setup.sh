#!/usr/bin/env bash
# ThingsBoard CE Server Bootstrap & Lifecycle Management Script
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

ENV_FILE=".env"
ENV_EXAMPLE=".env.example"
INIT_MARKER=".initialized"

log_info() { echo "[INFO] $1"; }
log_ok()   { echo "[OK] $1"; }
log_warn() { echo "[WARN] $1"; }
log_err()  { echo "[ERROR] $1" >&2; }

check_docker() {
    command -v docker >/dev/null 2>&1 || { log_err "Docker is not installed."; exit 1; }
    docker compose version >/dev/null 2>&1 || { log_err "Docker Compose v2 plugin is required."; exit 1; }
    docker info >/dev/null 2>&1 || { log_err "Docker daemon is unreachable."; exit 1; }
}

ensure_env() {
    if [ ! -f "$ENV_FILE" ]; then
        cp "$ENV_EXAMPLE" "$ENV_FILE"
        chmod 600 "$ENV_FILE"
        log_err "Created $ENV_FILE from $ENV_EXAMPLE. Set a strong POSTGRES_PASSWORD in $ENV_FILE and re-run."
        exit 1
    fi
    if grep -q '^POSTGRES_PASSWORD=CHANGE_ME_STRONG_PASSWORD$' "$ENV_FILE"; then
        log_err "POSTGRES_PASSWORD in $ENV_FILE is still the placeholder. Replace it before starting."
        exit 1
    fi
}

initialize_db() {
    if [ -f "$INIT_MARKER" ]; then
        log_info "Database already initialized ($INIT_MARKER present)."
        return
    fi
    log_info "Starting PostgreSQL..."
    docker compose up -d postgres
    until [ "$(docker inspect -f '{{.State.Health.Status}}' tb-postgres 2>/dev/null || true)" = "healthy" ]; do
        sleep 2
    done
    local load_demo
    load_demo=$(grep -E '^LOAD_DEMO=' "$ENV_FILE" 2>/dev/null | cut -d '=' -f2 || true)
    load_demo="${load_demo:-false}"
    log_info "Running ThingsBoard schema installation (LOAD_DEMO=$load_demo)..."
    docker compose run --rm -e INSTALL_TB=true -e LOAD_DEMO="$load_demo" thingsboard-ce
    touch "$INIT_MARKER"
    log_ok "ThingsBoard schema initialized."
}

cmd_start() {
    check_docker
    ensure_env
    initialize_db
    docker compose up -d
    log_ok "ThingsBoard CE started."
    log_warn "Security checklist: change default sysadmin/tenant passwords, restrict unused ports, and put HTTPS + MQTT TLS (8883) in front for production."
}

cmd_reset() {
    check_docker
    log_warn "This destroys all ThingsBoard data, devices, and dashboards."
    read -r -p "Type YES to confirm: " confirm
    [ "$confirm" = "YES" ] || { log_info "Aborted."; exit 0; }
    docker compose down -v --remove-orphans
    rm -f "$INIT_MARKER"
    log_ok "Reset complete."
}

case "${1:-start}" in
    start)     cmd_start ;;
    down|stop) check_docker; docker compose down ;;
    logs)      check_docker; docker compose logs -f ;;
    status|ps) check_docker; docker compose ps ;;
    reset)     cmd_reset ;;
    *) echo "Usage: $0 {start|down|logs|status|reset}"; exit 1 ;;
esac
