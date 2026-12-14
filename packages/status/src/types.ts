/**
 * Public status contract for the Salora backend.
 *
 * `schemaVersion` is bumped whenever the JSON shape changes in a
 * backwards-incompatible way, so consumers can branch on it.
 */
export const STATUS_SCHEMA_VERSION = 1 as const;

/** How often the status cron runs, in seconds (must match `triggers.crons`). */
export const CRON_INTERVAL_SECONDS = 300;

export type StatusLevel = "ok" | "degraded" | "down";

export interface StatusCheckResult {
  /** Stable identifier for the check, e.g. `database`. */
  name: string;
  status: StatusLevel;
  /** Wall-clock time spent running the check, in milliseconds. */
  durationMs: number;
  /** Human readable detail. Never contains secret values. */
  message: string | null;
}

export interface StatusCronInfo {
  /** ISO timestamp of the last persisted cron run, or `null` if none yet. */
  lastRunAt: string | null;
  lastStatus: StatusLevel | null;
  intervalSeconds: number;
  /** Best-effort estimate of the next scheduled run. */
  nextRunAt: string | null;
}

export interface StatusReport {
  schemaVersion: typeof STATUS_SCHEMA_VERSION;
  status: StatusLevel;
  /** ISO timestamp of when the live checks were evaluated. */
  timestamp: string;
  environment: string;
  checks: StatusCheckResult[];
  cron: StatusCronInfo;
}

/** The live part of a report, before cron metadata is attached. */
export interface EvaluatedStatus {
  status: StatusLevel;
  timestamp: string;
  environment: string;
  checks: StatusCheckResult[];
}

/** A persisted `status_check_run` row. */
export interface StatusRunRow {
  startedAt: number;
  finishedAt: number;
  durationMs: number;
  status: StatusLevel;
  checks: StatusCheckResult[];
  source: string;
}
