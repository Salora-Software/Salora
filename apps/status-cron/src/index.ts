import { runScheduledCheck, type StatusEnv } from "@salora/status";

/**
 * Standalone cron Worker.
 *
 * Cloudflare Cron Triggers invoke `scheduled()` every 5 minutes (see
 * `triggers.crons` in wrangler.jsonc). It runs the shared health checks and
 * persists a row to `status_check_run`, which the app's public `GET /api/status`
 * endpoint reads back as the `cron` block.
 *
 * It talks to D1 directly, so it needs no shared secret and no HTTP hop.
 */
export default {
  async scheduled(
    _controller: ScheduledController,
    env: StatusEnv,
    ctx: ExecutionContext,
  ): Promise<void> {
    ctx.waitUntil(runScheduledCheck(env));
  },
};
