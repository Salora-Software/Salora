# @salora/status

Shared health-check logic for the Salora backend status endpoint and the
`status-cron` Worker.

- `evaluateStatus(env)` — runs the check registry and returns a live status.
- `buildStatusReport(env)` — live checks plus the latest cron run, shaped as the
  public `/api/status` JSON payload.
- `runScheduledCheck(env)` — evaluates, persists a row to `status_check_run`,
  and prunes old rows. Used by the every-5-minutes cron.

The module is intentionally self-contained (no `@/` aliases, no Drizzle) so it
can be bundled by both the SvelteKit backend build and the standalone cron
Worker.
