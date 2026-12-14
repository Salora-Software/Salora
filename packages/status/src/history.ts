import type { StatusEnv } from "./checks";
import { resolveDb } from "./db";
import {
  HISTORY_DAYS,
  type StatusDailyBucket,
  type StatusService,
  type StatusUptimeSummary,
} from "./types";

const TABLE = "status_check_run";

interface DailyRow {
  day: string;
  ok: number;
  degraded: number;
  down: number;
  total: number;
  totalDurationMs: number;
}

const round2 = (value: number): number => Math.round(value * 100) / 100;

/** UTC `YYYY-MM-DD` for "today minus `daysAgo`". */
function utcDayKey(daysAgo: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - daysAgo);
  return date.toISOString().slice(0, 10);
}

function toBucket(date: string, row?: DailyRow): StatusDailyBucket {
  const total = row?.total ?? 0;
  const down = row?.down ?? 0;

  return {
    date,
    total,
    ok: row?.ok ?? 0,
    degraded: row?.degraded ?? 0,
    down,
    uptimePercent: total > 0 ? round2(((total - down) / total) * 100) : null,
    avgDurationMs:
      row && total > 0 ? Math.round(row.totalDurationMs / total) : null,
  };
}

function emptySummary(): StatusUptimeSummary {
  return {
    periodDays: HISTORY_DAYS,
    totalRuns: 0,
    ok: 0,
    degraded: 0,
    down: 0,
    uptimePercent: null,
    avgDurationMs: null,
    daily: Array.from({ length: HISTORY_DAYS }, (_, index) =>
      toBucket(utcDayKey(HISTORY_DAYS - 1 - index)),
    ),
  };
}

/**
 * Aggregate the last `HISTORY_DAYS` of runs for one service into a dense daily
 * series plus overall totals. Uptime counts anything that is not `down` as up,
 * so a `degraded` run does not reduce uptime.
 */
export async function getUptimeSummary(
  env: StatusEnv,
  service: StatusService,
): Promise<StatusUptimeSummary> {
  const db = resolveDb(env);
  if (!db) return emptySummary();

  const since = Math.floor(Date.now() / 1000) - HISTORY_DAYS * 24 * 60 * 60;

  try {
    const { results } = await db
      .prepare(
        `SELECT date(startedAt, 'unixepoch') AS day,
                SUM(CASE WHEN status = 'ok' THEN 1 ELSE 0 END) AS ok,
                SUM(CASE WHEN status = 'degraded' THEN 1 ELSE 0 END) AS degraded,
                SUM(CASE WHEN status = 'down' THEN 1 ELSE 0 END) AS down,
                COUNT(*) AS total,
                SUM(durationMs) AS totalDurationMs
         FROM ${TABLE}
         WHERE service = ? AND startedAt >= ?
         GROUP BY day
         ORDER BY day ASC`,
      )
      .bind(service, since)
      .all<DailyRow>();

    const byDay = new Map(results.map((row) => [row.day, row]));

    const daily: StatusDailyBucket[] = [];
    for (let index = 0; index < HISTORY_DAYS; index++) {
      const key = utcDayKey(HISTORY_DAYS - 1 - index);
      daily.push(toBucket(key, byDay.get(key)));
    }

    const totalRuns = daily.reduce((sum, day) => sum + day.total, 0);
    const down = daily.reduce((sum, day) => sum + day.down, 0);
    const totalDurationMs = results.reduce(
      (sum, row) => sum + (row.totalDurationMs ?? 0),
      0,
    );

    return {
      periodDays: HISTORY_DAYS,
      totalRuns,
      ok: daily.reduce((sum, day) => sum + day.ok, 0),
      degraded: daily.reduce((sum, day) => sum + day.degraded, 0),
      down,
      uptimePercent:
        totalRuns > 0 ? round2(((totalRuns - down) / totalRuns) * 100) : null,
      avgDurationMs:
        totalRuns > 0 ? Math.round(totalDurationMs / totalRuns) : null,
      daily,
    };
  } catch {
    // Table may not exist yet (migration not applied); report "no data".
    return emptySummary();
  }
}
