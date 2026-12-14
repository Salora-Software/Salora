import { aggregateStatus, runChecks, type StatusEnv } from "./checks";
import { resolveDb } from "./db";
import { getUptimeSummary } from "./history";
import {
  CRON_INTERVAL_SECONDS,
  HISTORY_DAYS,
  STATUS_SCHEMA_VERSION,
  type EvaluatedStatus,
  type StatusCheckResult,
  type StatusLevel,
  type StatusReport,
  type StatusRunRow,
} from "./types";

/** Keep the full reporting window of runs (matches `HISTORY_DAYS`). */
const RETENTION_SECONDS = HISTORY_DAYS * 24 * 60 * 60;

const TABLE = "status_check_run";

/** Run the check registry and aggregate the result. */
export async function evaluateStatus(env: StatusEnv): Promise<EvaluatedStatus> {
  const db = resolveDb(env);
  const timestamp = new Date().toISOString();
  const environment = env.NODE_ENV ?? "unknown";

  let checks: StatusCheckResult[];
  if (!db) {
    checks = [
      {
        name: "database",
        status: "down",
        durationMs: 0,
        message: "database binding is not available",
      },
    ];
  } else {
    checks = await runChecks({ db, env });
  }

  return {
    status: aggregateStatus(checks),
    timestamp,
    environment,
    checks,
  };
}

/** Evaluate and persist a run row. */
export async function recordRun(
  env: StatusEnv,
  source: string,
): Promise<StatusRunRow> {
  const db = resolveDb(env);
  const startMs = Date.now();
  const evaluated = await evaluateStatus(env);
  const endMs = Date.now();

  const row: StatusRunRow = {
    startedAt: Math.floor(startMs / 1000),
    finishedAt: Math.floor(endMs / 1000),
    durationMs: endMs - startMs,
    status: evaluated.status,
    checks: evaluated.checks,
    source,
  };

  if (db) {
    await db
      .prepare(
        `INSERT INTO ${TABLE} (id, startedAt, finishedAt, durationMs, status, checks, source, error)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        crypto.randomUUID(),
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

  return row;
}

interface RunDbRow {
  startedAt: number;
  finishedAt: number;
  durationMs: number;
  status: string;
  checks: string;
  source: string;
}

/** Latest persisted run, or `null` when none exists / the table is missing. */
export async function getLatestRun(
  env: StatusEnv,
): Promise<StatusRunRow | null> {
  const db = resolveDb(env);
  if (!db) return null;

  try {
    const row = await db
      .prepare(
        `SELECT startedAt, finishedAt, durationMs, status, checks, source
         FROM ${TABLE} ORDER BY startedAt DESC LIMIT 1`,
      )
      .first<RunDbRow>();

    if (!row) return null;

    return {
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

/** Full public report: live checks plus cron + 90-day uptime history. */
export async function buildStatusReport(env: StatusEnv): Promise<StatusReport> {
  const [evaluated, latest, uptime] = await Promise.all([
    evaluateStatus(env),
    getLatestRun(env),
    getUptimeSummary(env),
  ]);

  return {
    schemaVersion: STATUS_SCHEMA_VERSION,
    ...evaluated,
    cron: {
      lastRunAt: latest
        ? new Date(latest.startedAt * 1000).toISOString()
        : null,
      lastStatus: latest?.status ?? null,
      intervalSeconds: CRON_INTERVAL_SECONDS,
      nextRunAt: latest
        ? new Date(
            (latest.startedAt + CRON_INTERVAL_SECONDS) * 1000,
          ).toISOString()
        : null,
    },
    uptime,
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

/** Cron entrypoint: record a run and prune old rows. */
export async function runScheduledCheck(
  env: StatusEnv,
): Promise<StatusRunRow | null> {
  try {
    const row = await recordRun(env, "cron");
    await pruneRuns(env);
    return row;
  } catch (error) {
    console.error("[status] scheduled check failed", error);
    return null;
  }
}
