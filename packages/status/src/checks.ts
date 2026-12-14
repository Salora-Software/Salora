import type { StatusCheckResult, StatusLevel } from "./types";

/**
 * Minimal structural view of the Cloudflare D1 binding. Keeping this local
 * avoids pulling Drizzle (or Cloudflare runtime types) into the cron Worker.
 */
export interface D1StatementLike {
  bind(...values: unknown[]): D1StatementLike;
  first<T = unknown>(): Promise<T | null>;
  all<T = unknown>(): Promise<{ results: T[] }>;
  run(): Promise<unknown>;
}

export interface D1Like {
  prepare(query: string): D1StatementLike;
}

/**
 * Environment needed to run the status checks. Extra properties (e.g. the full
 * backend `Env`) are allowed, so callers can pass their environment directly.
 */
export interface StatusEnv {
  NODE_ENV?: string;
  DB?: unknown;
  DB_DEV?: unknown;
  PUBLIC_CDN_URL?: string;
  MAIL_EMAIL_SENDER?: string;
  MAIL_FALLBACK_SERVER?: string;
  MAIL_FALLBACK_PORT?: string;
  MAIL_FALLBACK_USERNAME?: string;
  MAIL_FALLBACK_PASSWORD?: string;
}

export interface CheckContext {
  db: D1Like | null;
  env: StatusEnv;
}

/** A check is reported as `degraded` if it takes longer than this. */
const SLOW_CHECK_MS = 500;

/** Tables that must exist for the application to function. */
const REQUIRED_TABLES = [
  "user",
  "organization",
  "member",
  "service",
  "booking",
  "session",
];

/**
 * Runs a check body and normalises timing/errors into a `StatusCheckResult`.
 * The body returns the status/message; throws become a `down` result.
 */
async function runCheck(
  name: string,
  body: () => Promise<{ status: StatusLevel; message: string | null }>,
): Promise<StatusCheckResult> {
  const start = Date.now();
  try {
    const { status, message } = await body();
    return { name, status, durationMs: Date.now() - start, message };
  } catch (error) {
    return {
      name,
      status: "down",
      durationMs: Date.now() - start,
      message: error instanceof Error ? error.message : "unknown error",
    };
  }
}

async function checkDatabase(ctx: CheckContext): Promise<StatusCheckResult> {
  const db = ctx.db as D1Like;
  const result = await runCheck("database", async () => {
    await db.prepare("SELECT 1 AS ok").first<{ ok: number }>();
    return { status: "ok", message: null };
  });

  if (result.status === "ok" && result.durationMs > SLOW_CHECK_MS) {
    return {
      ...result,
      status: "degraded",
      message: `database responded slowly (${result.durationMs}ms)`,
    };
  }
  return result;
}

async function checkSchema(ctx: CheckContext): Promise<StatusCheckResult> {
  const db = ctx.db as D1Like;
  return runCheck("schema", async () => {
    const { results } = await db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
      .all<{ name: string }>();

    const existing = new Set(results.map((row) => row.name));
    const missing = REQUIRED_TABLES.filter((table) => !existing.has(table));

    if (missing.length > 0) {
      return {
        status: "down",
        message: `missing tables: ${missing.join(", ")}`,
      };
    }
    return { status: "ok", message: null };
  });
}

function checkConfig(ctx: CheckContext): StatusCheckResult {
  const start = Date.now();
  const required = [
    "MAIL_FALLBACK_SERVER",
    "MAIL_FALLBACK_PORT",
    "MAIL_FALLBACK_USERNAME",
    "MAIL_FALLBACK_PASSWORD",
  ] as const;

  const missing = required.filter((key) => !ctx.env[key]);

  if (missing.length > 0) {
    return {
      name: "config",
      status: "degraded",
      durationMs: Date.now() - start,
      message: `fallback email is not fully configured (missing ${missing.length} value(s))`,
    };
  }

  return {
    name: "config",
    status: "ok",
    durationMs: Date.now() - start,
    message: null,
  };
}

/** `app` service: database connectivity, schema presence and config. */
export async function runAppChecks(
  ctx: CheckContext,
): Promise<StatusCheckResult[]> {
  if (!ctx.db) {
    return [
      {
        name: "database",
        status: "down",
        durationMs: 0,
        message: "database binding is not available",
      },
    ];
  }

  return [await checkDatabase(ctx), await checkSchema(ctx), checkConfig(ctx)];
}

async function checkCdn(ctx: CheckContext): Promise<StatusCheckResult> {
  return runCheck("cdn", async () => {
    const url = ctx.env.PUBLIC_CDN_URL;
    if (!url) {
      return {
        status: "degraded",
        message: "PUBLIC_CDN_URL is not configured",
      };
    }

    // Any non-5xx response proves the CDN edge is reachable; the root path may
    // legitimately 404, so only server errors / network failures count as down.
    const response = await fetch(url, { method: "GET" });
    if (response.status >= 500) {
      return {
        status: "down",
        message: `CDN responded with ${response.status}`,
      };
    }
    return { status: "ok", message: null };
  });
}

/** `widget` service: the booking widget is served from the CDN. */
export async function runWidgetChecks(
  ctx: CheckContext,
): Promise<StatusCheckResult[]> {
  return [await checkCdn(ctx)];
}

/** `mailing` service: delivery is handled by Cloudflare, so it is always up. */
export function runMailingChecks(): StatusCheckResult[] {
  return [
    {
      name: "cloudflare-email",
      status: "ok",
      durationMs: 0,
      message: "delivery handled by Cloudflare",
    },
  ];
}

/** Overall level: any `down` -> down, else any `degraded` -> degraded. */
export function aggregateStatus(checks: StatusCheckResult[]): StatusLevel {
  if (checks.some((check) => check.status === "down")) return "down";
  if (checks.some((check) => check.status === "degraded")) return "degraded";
  return "ok";
}
