import type { LayoutServerLoad } from './$types';
import type { SessionUserType } from '$lib/runes.svelte';

/**
 * The customer portal pages read `(await parent()).session` from their server
 * loads, which only sees `+layout.server.ts` data (not the root universal
 * `+layout.ts`). Fetch the session here so the portal can tell an expired link
 * apart from a valid one.
 */
export const load: LayoutServerLoad = async ({ fetch }) => {
	const response = await fetch('/api/auth/get-session').catch(() => null);
	const session = response && response.ok ? ((await response.json()) as SessionUserType) : null;

	return { session };
};
