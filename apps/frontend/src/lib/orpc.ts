import { createORPCClient } from '@orpc/client';
import { RPCLink } from '@orpc/client/fetch';
import { orpcCustomJsonSerializers, type ORPCClient } from '@salora/shared-types';
import { toast } from 'svelte-sonner';
import { errors } from './error-messages';
import { isAbortError } from './is-abort-error';
import { createTanstackQueryUtils } from '@orpc/tanstack-query';
import { browser } from '$app/environment';

const handleOrpcError = (err: any) => {
	// Cancelled/aborted requests are expected (navigation, query cancellation, ...).
	if (isAbortError(err)) return;

	try {
		if (err?.data?.issues) {
			// Zod error issues wrapper maybe?
			for (const issue of err.data.issues) {
				// @ts-ignore
				toast.error(errors[issue.message as keyof typeof errors] || errors.default);
			}
		} else if (err?.message) {
			let parsedErrors: { message: keyof typeof errors; code: keyof typeof errors }[];
			try {
				parsedErrors = JSON.parse(err.message);
				if (Array.isArray(parsedErrors)) {
					for (let error of parsedErrors) {
						// @ts-ignore
						toast.error(errors[error.message] || errors[error.code] || errors.default);
					}
					return;
				}
			} catch {
				// Ignore parse error
			}
			// @ts-ignore
			toast.error(errors[err.message as keyof typeof errors] || errors.default);
		} else {
			toast.error(errors.default);
		}
	} catch (e) {
		toast.error(errors.default);
	}
};

export const createOrpcClient = (backendUrl?: string, customFetch?: typeof fetch): ORPCClient =>
	createORPCClient<ORPCClient>(
		new RPCLink({
			url: (backendUrl || (browser ? window.location.origin : '')) + '/api/orpc',
			customJsonSerializers: orpcCustomJsonSerializers,
			fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
				// Gebruik de meegegeven SvelteKit fetch op SSR, of de globale fetch in de browser
				const fetchFn = customFetch || fetch;

				try {
					const response = await fetchFn(input, {
						...init,
						credentials: 'include'
					});

					if (!response.ok) {
						const clone = response.clone();
						try {
							const errorJson = await clone.json();
							if (errorJson && errorJson.error) {
								handleOrpcError(errorJson.error);
							}
						} catch (e) {
							// fallback
						}
					}
					return response;
				} catch (err) {
					// A cancelled request is not a failure; just bubble it up.
					if (isAbortError(err) || init?.signal?.aborted) {
						throw err;
					}
					handleOrpcError(err);
					throw err;
				}
			}
		})
	);

export const orpc = createOrpcClient();

export type ORPCTanstackUtils = ReturnType<typeof createTanstackQueryUtils<typeof orpc>>;
export const orpcT: ORPCTanstackUtils = createTanstackQueryUtils(orpc);
