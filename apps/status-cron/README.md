# status-cron

Standalone Cloudflare Worker that runs the Salora health checks every 5 minutes
via a [Cron Trigger](https://developers.cloudflare.com/workers/configuration/cron-triggers/)
and persists one row per service (`app`, `widget`, `mailing`) to the
`status_check_run` D1 table.

The checks and persistence logic live in [`@salora/status`](../../packages/status),
shared with the backend's public `GET /api/status` endpoint.

## Commands

```bash
# Local: exposes /__scheduled for manual cron testing
bun run dev
curl "http://localhost:8787/__scheduled?cron=*+*+*+*+*"

# Deploy
bun run deploy        # prod
bun run deploy:dev    # dev
```

The Worker only binds `DB` (prod) or `DB_DEV` (dev) based on `NODE_ENV`, matching
the app worker, so a dev cron never touches production data.
