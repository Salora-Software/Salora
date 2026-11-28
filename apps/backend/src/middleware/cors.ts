import type { Env } from "@/lib/env";
import { cors } from "hono/cors";
import type { MiddlewareHandler } from "hono";

/**
 * Public, unauthenticated ORPC procedures used by the embeddable booking
 * widget. They may be called from any origin, so they get `*` CORS without
 * credentials (the widget does not send cookies).
 */
const PUBLIC_WIDGET_PATHS = [
  "/orpc/v1/organisation/getOrganisation",
  "/orpc/v1/appointment/getAvailability",
  "/orpc/v1/appointment/getOccupancy",
  "/orpc/v1/appointment/createBooking",
];

const isPublicWidgetPath = (path: string): boolean => {
  const normalized = path.replace(/^\/api(?=\/)/, "");
  return PUBLIC_WIDGET_PATHS.some(
    (publicPath) =>
      normalized === publicPath ||
      normalized.startsWith(`${publicPath}/`) ||
      normalized.startsWith(`${publicPath}?`),
  );
};

export function createCorsMiddleware(env: Env): MiddlewareHandler {
  const allowedOrigins = env.TRUSTED_IPS.map((o) =>
    o.trim().replace(/\/$/, ""),
  ).filter(Boolean);

  // Public widget API: any origin (echoed, required for credentialed
  // requests), because `*` is not allowed together with credentials.
  const publicCors = cors({
    origin: (origin) => origin || null,
    allowMethods: ["GET", "POST", "OPTIONS"],
    allowHeaders: ["Content-Type", "Accept", "x-orpc-source"],
    credentials: true,
    maxAge: 86400,
  });

  // Everything else (auth, admin tRPC/ORPC): credentialed allowlist.
  const privateCors = cors({
    origin: (origin) => {
      // Server-to-server requests / Postman rarely send an Origin header.
      if (!origin) return allowedOrigins[0] || "*";

      const cleanOrigin = origin.trim().replace(/\/$/, "");

      // In dev, always allow localhost as a fallback.
      if (
        allowedOrigins.includes(cleanOrigin) ||
        cleanOrigin.includes("localhost")
      ) {
        return cleanOrigin;
      }

      return null;
    },
    allowMethods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    // Allow the headers needed for Better-Auth and ORPC.
    allowHeaders: [
      "Content-Type",
      "Authorization",
      "X-Requested-With",
      "Cookie",
      "Set-Cookie",
      "Accept",
      "x-orpc-source",
    ],
    credentials: true,
    maxAge: 86400,
  });

  return (c, next) =>
    isPublicWidgetPath(c.req.path) ? publicCors(c, next) : privateCors(c, next);
}
