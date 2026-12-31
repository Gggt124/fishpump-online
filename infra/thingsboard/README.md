# ThingsBoard CE Infrastructure

Canonical Docker Compose stack for ThingsBoard CE `4.3.1-latest` + PostgreSQL 16 (derived from `setup_thingsboard_docker_compose` and updated with retention TTL defaults verified against `thingsboard.yml` inside `thingsboard/tb-node:4.3.1-latest`).

> **Note:** On the existing LAN host (`192.168.1.51`), `~/infra/thingsboard/` already runs `tb-node` and `tb-postgres` on `tb_network`. Do **not** overwrite its `.env` or run `reset` on the live host. To apply the SQL TTL settings on an existing host, add the `SQL_TTL_*` variables to its compose/env and recreate only `thingsboard-ce` (`docker compose up -d thingsboard-ce`).

## Quick Start (New Server / VPS)

```bash
cd infra/thingsboard
cp .env.example .env   # set a strong POSTGRES_PASSWORD
chmod 600 .env
chmod +x setup.sh
./setup.sh
```

## Retention Defaults (`.env.example`)

- `SQL_TTL_TS_ENABLED=true`
- `SQL_TTL_TS_EXECUTION_INTERVAL=86400000` (runs daily)
- `SQL_TTL_TS_TS_KEY_VALUE_TTL=7776000` (90 days; applies to historical `ts_kv` rows — `ts_kv_latest` and WebSocket live updates stay intact, preserving `readNumber(v, fault)` pairing)
- `SQL_TTL_EVENTS_DEBUG_EVENTS_TTL=604800` (7 days)
- `SQL_TTL_NOTIFICATIONS_SECS=2592000` (30 days)

## Production Checklist

1. Change default `sysadmin@thingsboard.org` and `tenant@thingsboard.org` passwords immediately.
2. Put HTTPS reverse proxy in front of `:8080` and configure MQTT TLS `:8883` with a valid certificate.
3. Schedule `pg_dump` backups and disk-space monitoring for `tb_postgres_data`.
4. Run `python3 thingsboard/tb_setup.py --user <tenant-admin-email>` to provision rule chains, device/asset profiles, and widgets.
