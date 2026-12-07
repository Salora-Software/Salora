// src/lib/trpc.ts
import { createTRPCProxyClient, httpLink, type TRPCLink } from '@trpc/client';
// @ts-ignore
import type { FetchEsque } from '@trpc/client/dist/internals/types';
import type { AppRouter } from '@salora/shared-types';
import SuperJSON from '$lib/superjson';
import { env } from '$env/dynamic/public';
import { toast } from 'svelte-sonner';
import { observable } from '@trpc/server/observable';
import { errors, getErrorMessage } from './error-messages';
import { isAbortError } from './is-abort-error';
import type { inferRouterInputs, inferRouterOutputs } from '@trpc/server';
import { createTrpcQueryProxy } from './createTrpcQueryProxy';

const backendUrl = env.PUBLIC_BACKEND_BASE || '/api/trpc';

export const customLink: TRPCLink<AppRouter> = () => {
	return ({ next, op }) => {
		return observable((observer) => {
			const subscription = next(op).subscribe({
				next(value) {
					observer.next(value);
				},
				error(err) {
					// Cancelled/aborted requests are expected (navigation, query
					// cancellation, ...). Propagate without showing an error toast.
					if (isAbortError(err)) {
						observer.error(err);
						return;
					}

					try {
						let parsedErrors: { message: keyof typeof errors; code: keyof typeof errors }[] =
							JSON.parse(err.message);

						for (let error of parsedErrors) {
							console.error(error);
							toast.error(
								getErrorMessage(error.message) || getErrorMessage(error.code) || errors.default
							);
						}
					} catch (e) {
						if (Array.isArray(err)) {
							for (let error of err) {
								console.error(error);
								toast.error(getErrorMessage(error.message) || errors.default);
							}
						} else {
							console.error(err);
							toast.error(getErrorMessage(err.message) || errors.default);
						}
					}
					observer.error(err);
				},
				complete() {
					observer.complete();
				}
			});
			return () => subscription.unsubscribe();
		});
	};
};
export const trpc = createTRPCProxyClient<AppRouter>({
	links: [
		customLink,
		httpLink({
			url: backendUrl,
			transformer: SuperJSON,
			fetch: (url, options) => {
				return fetch(url, {
					...options,
					credentials: 'include'
				});
			}
		})
	]
});

export const trpcQuery = createTrpcQueryProxy<AppRouter>(trpc);

export const trpcS = createTRPCProxyClient<AppRouter>({
	links: [
		httpLink({
			url: backendUrl,
			transformer: SuperJSON,
			fetch: (url, options) => {
				return fetch(url, {
					...options,
					credentials: 'include'
				});
			}
		})
	]
});
export const trpcOnServer = (fetch: FetchEsque) =>
	createTRPCProxyClient<AppRouter>({
		links: [
			customLink,
			httpLink({
				url: '/api/trpc',
				transformer: SuperJSON,
				fetch
			})
		]
	});

export type RouterInput = inferRouterInputs<AppRouter>;
export type RouterOutput = inferRouterOutputs<AppRouter>;

export type BranchType = RouterOutput['v1']['authenticated']['organization']['getBranches'][number];
export type CalendarType =
	RouterOutput['v1']['authenticated']['calendar']['getCalendar']['items'][number];
export type ServiceType = BranchType['services'][number];
export type MemberType = BranchType['members'][number];
