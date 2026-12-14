#!/usr/bin/env node
/**
 * Cloudflare Cron Trigger support for the main (SvelteKit) Worker.
 *
 * `@sveltejs/adapter-cloudflare` generates `_worker.js` with only a `fetch`
 * handler. Cloudflare Cron Triggers require a `scheduled` export, otherwise
 * every run logs:
 *   "Received a ScheduledEvent but we lack a handler for ScheduledEvents"
 *
 * This runs after `vite build` and appends a `scheduled` handler that reuses
 * the shared status checks from `@salora/status` — the exact same logic the
 * standalone `apps/status-cron` Worker runs. It is idempotent, so running the
 * build twice does not duplicate anything.
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const workerPath = path.join(
	root,
	"apps/frontend/.svelte-kit/cloudflare/_worker.js"
);

if (!existsSync(workerPath)) {
	console.error(`[inject-scheduled] worker not found: ${workerPath}`);
	console.error("[inject-scheduled] did `vite build` run first?");
	process.exit(1);
}

const MARKER = "/* @salora:scheduled-handler */";
let source = readFileSync(workerPath, "utf8");

if (source.includes(MARKER)) {
	console.log("[inject-scheduled] scheduled() handler already present, skipping");
	process.exit(0);
}

// The adapter ends the file with `export { <name> as default };`. Grab that
// name so we can extend the default export with a `scheduled` handler.
const match = source.match(
	/export\s*\{\s*([A-Za-z0-9_$]+)\s+as\s+default\s*\}\s*;?\s*$/
);
if (!match) {
	console.error(
		"[inject-scheduled] could not locate the default export in the generated worker"
	);
	process.exit(1);
}
const defaultExport = match[1];

source += `

${MARKER}
import { runScheduledCheck as __runScheduledCheck } from "@salora/status";

${defaultExport}.scheduled = (_controller, env, ctx) =>
	ctx.waitUntil(__runScheduledCheck(env));
`;

writeFileSync(workerPath, source);
console.log(
	`[inject-scheduled] added scheduled() handler to ${path.relative(root, workerPath)}`
);
