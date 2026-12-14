import { buildStatusReport, runScheduledCheck } from "@salora/status";

import type { createRouter } from "@/lib/factory";

/**
 * Public status endpoints.
 *
 * - `GET /status` returns the machine-readable status JSON. `200` when the
 *   service is `ok`/`degraded`, `503` when it is `down`, so uptime monitors can
 *   key off the HTTP status.
 * - `POST /status/run` runs the checks and persists a run row. It is gated by
 *   `STATUS_CRON_SECRET` and is intended for the cron Worker (or manual
 *   triggers); it is not exposed to browsers.
 */
export function createStatusRoutes(app: ReturnType<typeof createRouter>) {
  app.get("/status", async (c) => {
    const report = await buildStatusReport(c.get("env"));
    return c.json(report, report.status === "down" ? 503 : 200);
  });

  app.post("/status/run", async (c) => {
    const secret = c.get("env").STATUS_CRON_SECRET;
    const provided = c.req.header("x-status-cron-secret");

    if (!secret || provided !== secret) {
      return c.json({ error: "unauthorized" }, 401);
    }

    await runScheduledCheck(c.get("env"));
    const report = await buildStatusReport(c.get("env"));
    return c.json(report, 200);
  });
}
