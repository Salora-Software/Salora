import {
  aggregateStatus,
  runAppChecks,
  runMailingChecks,
  runWidgetChecks,
  type CheckContext,
  type StatusEnv,
} from "./checks";
import { resolveDb } from "./db";
import { getUptimeSummary } from "./history";
import {
  CRON_INTERVAL_SECONDS,
  HISTORY_DAYS,
  STATUS_SCHEMA_VERSION,
  STATUS_SERVICES,
  type EvaluatedStatus,
  type StatusCheckResult,
  type StatusLevel,
  type StatusReport,
  type StatusRunRow,
  type StatusService,
  type StatusServiceReport,
} from "./types";

/** Keep the full reporting window of runs (matches `HISTORY_DAYS`). */
const RETENTION_SECONDS = HISTORY_DAYS * 24 * 60 * 60;

const TABLE = "status_check_run";

/** Run the checks belonging to a single service. */
async function runServiceChecks(
  service: StatusService,
  ctx: CheckContext,
): Promise<StatusCheckResult[]> {
  switch (service) {
    case "app":
      return runAppChecks(ctx);
    case "widget":
      return runWidgetChecks(ctx);
    case "mailing":
      return runMailingChecks();
  }
}

/** Evaluate the live checks for one service. */
export async function evaluateService(
  env: StatusEnv,
  service: StatusService,
): Promise<EvaluatedStatus> {
  const db = resolveDb(env);
  const checks = await runServiceChecks(service, { db, env });

  return {
    status: aggregateStatus(checks),
    timestamp: new Date().toISOString(),
    environment: env.NODE_ENV ?? "unknown",
    checks,
  };
}

/** Worst status across services. */
function aggregateServices(services: StatusServiceReport[]): StatusLevel {
  if (services.some((service) => service.status === "down")) return "down";
  if (services.some((service) => service.status === "degraded"))
    return "degraded";
  return "ok";
}

/** Evaluate and persist one run row per service. */
export async function recordRuns(
  env: StatusEnv,
  source: string,
): Promise<StatusRunRow[]> {
  const db = resolveDb(env);
  const startedAt = Math.floor(Date.now() / 1000);

  const rows: StatusRunRow[] = [];
  for (const service of STATUS_SERVICES) {
    const startMs = Date.now();
    const evaluated = await evaluateService(env, service);
    const endMs = Date.now();

    rows.push({
      service,
      startedAt,
      finishedAt: Math.floor(endMs / 1000),
      durationMs: endMs - startMs,
      status: evaluated.status,
      checks: evaluated.checks,
      source,
    });
  }

  if (db) {
    const insert = db.prepare(
      `INSERT INTO ${TABLE} (id, service, startedAt, finishedAt, durationMs, status, checks, source, error)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );

    for (const row of rows) {
      await insert
        .bind(
          crypto.randomUUID(),
          row.service,
          row.startedAt,
          row.finishedAt,
          row.durationMs,
          row.status,
          JSON.stringify(row.checks),
          source,
          null,
        )
        .run();
    }
  }

  return rows;
}

interface RunDbRow {
  service: string;
  startedAt: number;
  finishedAt: number;
  durationMs: number;
  status: string;
  checks: string;
  source: string;
}

/** Latest persisted run for a service, or `null` when none exists. */
export async function getLatestRun(
  env: StatusEnv,
  service: StatusService,
): Promise<StatusRunRow | null> {
  const db = resolveDb(env);
  if (!db) return null;

  try {
    const row = await db
      .prepare(
        `SELECT service, startedAt, finishedAt, durationMs, status, checks, source
         FROM ${TABLE} WHERE service = ? ORDER BY startedAt DESC LIMIT 1`,
      )
      .bind(service)
      .first<RunDbRow>();

    if (!row) return null;

    return {
      service: row.service as StatusService,
      startedAt: row.startedAt,
      finishedAt: row.finishedAt,
      durationMs: row.durationMs,
      status: row.status as StatusLevel,
      checks: JSON.parse(row.checks) as StatusCheckResult[],
      source: row.source,
    };
  } catch {
    return null;
  }
}

function toCronInfo(latest: StatusRunRow | null): StatusServiceReport["cron"] {
  return {
    lastRunAt: latest ? new Date(latest.startedAt * 1000).toISOString() : null,
    lastStatus: latest?.status ?? null,
    intervalSeconds: CRON_INTERVAL_SECONDS,
    nextRunAt: latest
      ? new Date(
          (latest.startedAt + CRON_INTERVAL_SECONDS) * 1000,
        ).toISOString()
      : null,
  };
}

/** Full public report: live checks plus cron + per-service uptime history. */
export async function buildStatusReport(env: StatusEnv): Promise<StatusReport> {
  const services = await Promise.all(
    STATUS_SERVICES.map(async (service): Promise<StatusServiceReport> => {
      const [evaluated, latest, uptime] = await Promise.all([
        evaluateService(env, service),
        getLatestRun(env, service),
        getUptimeSummary(env, service),
      ]);

      return {
        name: service,
        status: evaluated.status,
        checks: evaluated.checks,
        cron: toCronInfo(latest),
        uptime,
      };
    }),
  );

  return {
    schemaVersion: STATUS_SCHEMA_VERSION,
    status: aggregateServices(services),
    timestamp: new Date().toISOString(),
    environment: env.NODE_ENV ?? "unknown",
    services,
  };
}

/** Delete runs older than the retention window. Best-effort. */
export async function pruneRuns(env: StatusEnv): Promise<void> {
  const db = resolveDb(env);
  if (!db) return;

  const cutoff = Math.floor(Date.now() / 1000) - RETENTION_SECONDS;
  try {
    await db
      .prepare(`DELETE FROM ${TABLE} WHERE startedAt < ?`)
      .bind(cutoff)
      .run();
  } catch {
    // Table may not exist yet; nothing to prune.
  }
}

/** Cron entrypoint: record a run per service and prune old rows. */
export async function runScheduledCheck(env: StatusEnv): Promise<void> {
  try {
    await recordRuns(env, "cron");
    await pruneRuns(env);
  } catch (error) {
    console.error("[status] scheduled check failed", error);
  }
}
