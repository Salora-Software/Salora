import { generateRandomString } from "better-auth/crypto";
import type { Auth } from "./types";

/** How long the "view appointment" magic link in emails stays valid. */
const MAGIC_LINK_TTL_MS = 24 * 60 * 60 * 1000;

export async function generateDirectMagicLink(
  auth: Auth,
  ctx: { email: string; name?: string; callback?: string },
) {
  const { email, name } = ctx;
  const token = generateRandomString(32, "a-z", "A-Z");
  const context = await auth.$context;

  // Must match better-auth's magic-link verification format (>= 1.7): the
  // identifier is prefixed and the value is a JSON record with a `type` field.
  await context.internalAdapter.createVerificationValue({
    identifier: `magic-link:${token}`,
    value: JSON.stringify({ type: "magic-link", email, name: name ?? "" }),
    expiresAt: new Date(Date.now() + MAGIC_LINK_TTL_MS),
  });

  const baseUrl = auth.options.baseURL;
  const basePath = auth.options.basePath || "/api/auth";

  const magicLinkUrl = new URL(`${baseUrl}${basePath}/magic-link/verify`);
  magicLinkUrl.searchParams.set("token", token);
  magicLinkUrl.searchParams.set("callbackURL", ctx.callback || "/app");

  return magicLinkUrl.toString();
}
