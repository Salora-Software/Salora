import type { D1Like, StatusEnv } from "./checks";

/**
 * Pick the D1 binding the same way the backend does: development uses `DB_DEV`
 * so a dev-configured Worker can never touch production data.
 */
export function resolveDb(env: StatusEnv): D1Like | null {
  const binding = env.NODE_ENV === "development" ? env.DB_DEV : env.DB;
  return (binding as D1Like | undefined) ?? null;
}
