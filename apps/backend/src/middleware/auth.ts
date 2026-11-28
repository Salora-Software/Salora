import { createMiddleware } from "hono/factory";
import { eq } from "drizzle-orm";

import { createAuth, type CreateAuthOptions } from "@salora/auth";
import { schema, type DatabaseType } from "@salora/database";
import { renderEmail } from "@salora/emails";
import { sendEmailWithFailover } from "@salora/mailer";

import type { Env } from "@/lib/env";
import { getCredentials } from "@/lib/email/credentials";
import type { AppBindings, AuthInstance } from "@/lib/factory";
import { createLogger, type Logger } from "@/lib/log";

const DEFAULT_SENDER = "noreply@salora.app";

/**
 * Delivers the magic-link sign-in email. The customer portal can only be
 * reached through this link, so it must actually deliver mail: it prefers the
 * organization's own SMTP configuration (looked up from the recipient's
 * customer record) and falls back to the platform relay.
 *
 * Never throws so better-auth keeps returning its enumeration-safe success
 * response for every address.
 */
function createMagicLinkSender(
  db: DatabaseType,
  env: Env,
  logger: Logger,
): NonNullable<CreateAuthOptions["sendMagicLink"]> {
  return async ({ email, url }) => {
    try {
      const customerRow = await db.query.customer.findFirst({
        where: eq(schema.customer.email, email),
      });
      const organizationId = customerRow?.organizationId ?? "";

      const organization = organizationId
        ? await db.query.organization.findFirst({
            where: eq(schema.organization.id, organizationId),
          })
        : undefined;

      const credentials = await getCredentials(db, env, organizationId);
      if (credentials.length === 0) {
        logger.error(
          { email },
          "No SMTP credentials available to send the magic link",
        );
        return;
      }

      const companyName = organization?.name ?? "Salora";
      const body = await renderEmail("MagicLinkEmail", {
        previewText: "Je verificatielink",
        companyName,
        companyAddress: organization?.location ?? "",
        heading: "Verifieer je e-mailadres",
        content:
          "Klik op de knop hieronder om in te loggen bij je klantenportaal.\n\nDeze link is 24 uur geldig. Heb je dit niet aangevraagd? Dan kun je deze e-mail veilig negeren.",
        buttonText: "Inloggen",
        buttonLink: url,
      });

      const result = await sendEmailWithFailover({
        senderName: companyName,
        from: env.MAIL_EMAIL_SENDER ?? DEFAULT_SENDER,
        to: email,
        subject: "Je verificatielink",
        body,
        credentials,
      });

      logger.info(
        { organizationId, provider: result.provider },
        "Magic link email sent",
      );
    } catch (error) {
      logger.error({ email, error }, "Failed to send magic link email");
    }
  };
}

/**
 * Building a better-auth instance is comparatively cheap, but sharing one per
 * Worker isolate keeps route/plugin objects warm and lets better-auth's
 * in-memory rate limiter persist across requests.
 *
 * Keyed by drizzle instance (one per isolate) and `origin|basePath`, since the
 * auth instance embeds both.
 */
const authCache = new WeakMap<DatabaseType, Map<string, AuthInstance>>();

function getCachedAuth(
  db: DatabaseType,
  origin: string,
  trustedOrigins: string[],
  basePath: string,
  sendMagicLink: CreateAuthOptions["sendMagicLink"],
): AuthInstance {
  let byKey = authCache.get(db);
  if (!byKey) {
    byKey = new Map();
    authCache.set(db, byKey);
  }

  const key = `${origin}|${basePath}`;
  let auth = byKey.get(key);
  if (!auth) {
    auth = createAuth(db, origin, trustedOrigins, { basePath, sendMagicLink });
    byKey.set(key, auth);
  }

  return auth;
}

export function createAuthMiddleware(env: Env, basePath = "") {
  const logger = createLogger(env);

  return createMiddleware<AppBindings>(async (c, next) => {
    const url = new URL(c.req.url);
    const origin = url.origin;
    const db = c.get("drizzle");

    const auth = getCachedAuth(
      db,
      origin,
      env.TRUSTED_IPS,
      `${basePath}/auth`,
      createMagicLinkSender(db, env, logger),
    );

    c.set("auth", auth);
    await next();
  });
}
