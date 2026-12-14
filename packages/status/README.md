# @salora/status

Shared health-check logic for the Salora backend status endpoint and the
`status-cron` Worker.

The report tracks three services independently, each with its own live status
and rolling uptime history (`HISTORY_DAYS = 60`):

- **`app`** — database connectivity, schema presence and config.
- **`widget`** — a simple `fetch` to the CDN (`PUBLIC_CDN_URL`) that serves the
  booking widget.
- **`mailing`** — always `ok`; delivery is handled by Cloudflare.

- `evaluateService(env, service)` — runs one service's checks live.
- `buildStatusReport(env)` — live status per service plus the latest cron run and
  the 60-day uptime summary, shaped as the public `/api/status` JSON payload.
- `runScheduledCheck(env)` — evaluates every service, persists one row per
  service to `status_check_run`, and prunes old rows.

The module is intentionally self-contained (no `@/` aliases, no Drizzle) so it
can be bundled by both the SvelteKit backend build and the standalone cron
Worker.
