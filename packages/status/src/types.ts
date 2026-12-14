/**
 * Public status contract for the Salora backend.
 *
 * `schemaVersion` is bumped whenever the JSON shape changes in a
 * backwards-incompatible way, so consumers can branch on it.
 */
export const STATUS_SCHEMA_VERSION = 1 as const;

/** How often the status cron runs, in seconds (must match `triggers.crons`). */
export const CRON_INTERVAL_SECONDS = 300;

/** Rolling window (in days) of run history kept and reported. */
export const HISTORY_DAYS = 60;

/** The services tracked independently in the status report. */
export const STATUS_SERVICES = ["app", "widget", "mailing"] as const;
export type StatusService = (typeof STATUS_SERVICES)[number];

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

/** One day of history, Uptime-Kuma style. */
export interface StatusDailyBucket {
  /** UTC date, `YYYY-MM-DD`. */
  date: string;
  total: number;
  ok: number;
  degraded: number;
  down: number;
  /** `(total - down) / total * 100`, or `null` when there were no runs. */
  uptimePercent: number | null;
  avgDurationMs: number | null;
}

/** Rolling history summary backing the daily bars. */
export interface StatusUptimeSummary {
  periodDays: number;
  totalRuns: number;
  ok: number;
  degraded: number;
  down: number;
  /** `(total - down) / total * 100`, or `null` when there were no runs. */
  uptimePercent: number | null;
  avgDurationMs: number | null;
  /** Dense series, oldest first, one entry per day (no-data days included). */
  daily: StatusDailyBucket[];
}

/** Live status + history for a single service. */
export interface StatusServiceReport {
  name: StatusService;
  status: StatusLevel;
  checks: StatusCheckResult[];
  cron: StatusCronInfo;
  uptime: StatusUptimeSummary;
}

export interface StatusReport {
  schemaVersion: typeof STATUS_SCHEMA_VERSION;
  /** Worst status across all services. */
  status: StatusLevel;
  /** ISO timestamp of when the live checks were evaluated. */
  timestamp: string;
  environment: string;
  services: StatusServiceReport[];
}

/** The live part of a single service, before cron metadata is attached. */
export interface EvaluatedStatus {
  status: StatusLevel;
  timestamp: string;
  environment: string;
  checks: StatusCheckResult[];
}

/** A persisted `status_check_run` row. */
export interface StatusRunRow {
  service: StatusService;
  startedAt: number;
  finishedAt: number;
  durationMs: number;
  status: StatusLevel;
  checks: StatusCheckResult[];
  source: string;
}
