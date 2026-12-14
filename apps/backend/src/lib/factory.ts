import type { OpenAPIHandler } from "@orpc/openapi/fetch";
import type { RPCHandler } from "@orpc/server/fetch";
import cuid from "cuid";
import { Hono } from "hono";
import { requestId } from "hono/request-id";

import type { createDb } from "@salora/database";

import { registerEvents } from "@/events";
import type { Env } from "@/lib/env";
import type { Logger } from "@/lib/log";
import { createAuthMiddleware } from "@/middleware/auth";
import { createCorsMiddleware } from "@/middleware/cors";
import { drizzleMiddleware } from "@/middleware/drizzle";
import { createEnvMiddleware } from "@/middleware/env";
import { loggerMiddleware } from "@/middleware/log";
import { orpcMiddleware } from "@/middleware/orpc";
import { createBetterAuthRoutes } from "@/routes/auth";
import { createORPCRoutes } from "@/routes/orpc";
import { createTrpcRoutes } from "@/routes/trpc";
import { createScalarRoutes } from "@/routes/scalar";
import { createStatusRoutes } from "@/routes/status";
import { createAuth } from "@salora/auth";

export type AuthInstance = ReturnType<typeof createAuth>;
export type SessionResult = Awaited<
  ReturnType<AuthInstance["api"]["getSession"]>
>;

export interface AppBindings {
  Variables: {
    logger: Logger;
    env: Env;
    drizzle: ReturnType<typeof createDb>;
    corsChecked: boolean;
    auth: AuthInstance;
    /** Per-request memoized session lookup, set by `getRequestSession`. */
    session?: Promise<SessionResult>;
    orpcHandler: RPCHandler<any>;
    trpcHandler: any;
    openapiHandler: OpenAPIHandler<any>;
    waitUntil: (promise: Promise<unknown>) => void;
  };
}

export function createRouter() {
  return new Hono<AppBindings>();
}

export interface CreateAppOptions {
  basePath?: string;
}

export function createApp(env: Env, options: CreateAppOptions = {}) {
  let router = createRouter();

  if (options.basePath) {
    router = router.basePath(options.basePath);
  }

  // Register middleware
  router.use(createCorsMiddleware(env));
  router.use(createEnvMiddleware(env));
  router.use(
    requestId({
      generator: cuid,
    }),
  );
  router.use(loggerMiddleware);
  router.use(drizzleMiddleware);
  router.use(createAuthMiddleware(env, options.basePath));
  router.use(orpcMiddleware);

  // Register routes
  createBetterAuthRoutes(router);
  createTrpcRoutes(router, options.basePath);
  createORPCRoutes(router, options.basePath);
  createScalarRoutes(router, options.basePath);
  createStatusRoutes(router);
  registerEvents(router);
  return router;
}
