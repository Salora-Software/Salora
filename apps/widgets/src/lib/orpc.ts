import { createORPCClient } from '@orpc/client';
import { RPCLink } from '@orpc/client/fetch';
import { orpcCustomJsonSerializers, type ORPCClient } from '@salora/shared-types';
import { toast } from 'svelte-sonner';
import { errors } from './error-messages';

const DEFAULT_BACKEND_URL = 'http://localhost:5173';

const normalizeBackendUrl = (url?: string | null): string => {
	const base = (url ?? DEFAULT_BACKEND_URL).replace(/\/+$/, '');
	// The API is mounted at `/api`; accept endpoints with or without it so a
	// bare origin (e.g. `https://new.salora.app`) keeps working.
	return /\/api$/.test(base) ? base : `${base}/api`;
};

const resolvedBackendUrl = normalizeBackendUrl();

const handleOrpcError = (err: any) => {
	try {
		if (err?.data?.issues) {
			// Zod error issues wrapper maybe?
			for (const issue of err.data.issues) {
				toast.error(errors[issue.message as keyof typeof errors] || errors.default);
			}
		} else if (err?.message) {
			let parsedErrors: { message: keyof typeof errors; code: keyof typeof errors }[];
			try {
				parsedErrors = JSON.parse(err.message);
				if (Array.isArray(parsedErrors)) {
					for (let error of parsedErrors) {
						toast.error(errors[error.message] || errors[error.code] || errors.default);
					}
					return;
				}
			} catch {
				// Ignore parse error
			}
			toast.error(errors[err.message as keyof typeof errors] || errors.default);
		} else {
			toast.error(errors.default);
		}
	} catch (e) {
		toast.error(errors.default);
	}
};

export const createOrpcClient = (backendUrl?: string): ORPCClient =>
	createORPCClient<ORPCClient>(
		new RPCLink({
			url: `${normalizeBackendUrl(backendUrl)}/orpc`,
			customJsonSerializers: orpcCustomJsonSerializers,
			fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
				try {
					const response = await fetch(input, {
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
					handleOrpcError(err);
					throw err;
				}
			}
		})
	);

export const orpc = createOrpcClient(resolvedBackendUrl);

export const orpcS: ORPCClient = createORPCClient<ORPCClient>(
	new RPCLink({
		url: `${resolvedBackendUrl}/orpc`,
		customJsonSerializers: orpcCustomJsonSerializers,
		fetch: async (url, options) =>
			fetch(url, {
				...options,
				credentials: 'include'
			})
	})
); // Server fetch without toast

export const orpcOnServer = (fetchFn: typeof fetch, backendUrl?: string): ORPCClient =>
	createORPCClient<ORPCClient>(
		new RPCLink({
			url: `${normalizeBackendUrl(backendUrl ?? resolvedBackendUrl)}/orpc`,
			customJsonSerializers: orpcCustomJsonSerializers,
			fetch: fetchFn as any
		})
	);
