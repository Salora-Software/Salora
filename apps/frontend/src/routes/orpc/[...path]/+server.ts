import { createApp } from '@backend/lib/factory';
import { parseEnv } from '@backend/lib/env';

import type { RequestHandler } from './$types';

/**
 * Compatibility alias for the API. Widgets configured with a bare origin
 * (e.g. `https://new.salora.app`) call `/orpc/...` directly, while the Hono
 * app is mounted under `/api`. Rewrite the path so those requests are handled
 * by the same app — CORS middleware included.
 */
let app: ReturnType<typeof createApp> | undefined;

const handler: RequestHandler = ({ request, platform }) => {
	const rawEnv = (platform?.env ?? {}) as Record<string, unknown>;

	if (!app) {
		app = createApp(parseEnv(rawEnv), { basePath: '/api' });
	}

	const url = new URL(request.url);
	url.pathname = `/api${url.pathname}`;

	return app.fetch(new Request(url, request), rawEnv as never, platform?.ctx as never);
};

export const GET = handler;
export const POST = handler;
export const PUT = handler;
export const PATCH = handler;
export const DELETE = handler;
export const OPTIONS = handler;
export const HEAD = handler;
