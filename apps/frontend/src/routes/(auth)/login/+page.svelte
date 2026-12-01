<script lang="ts">
	import { page } from '$app/state';
	import { login, register } from './auth.remote';
	import { loginSchema, registerSchema } from '$lib/auth-schema';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Input } from '$lib/components/ui/input/index.js';
	import { Label } from '$lib/components/ui/label/index.js';
	import { PasswordInput } from '$lib/components/ui/password-input';
	import { t } from '$lib/translation';

	let mode = $state<'login' | 'register'>('login');
	let isRegister = $derived(mode === 'register');

	// Only reveal validation issues once a field has been touched (blurred).
	let touched = $state({ name: false, email: false, password: false });
	function switchMode(next: 'login' | 'register') {
		mode = next;
		touched = { name: false, email: false, password: false };
	}

	// Where to send the user after a successful login/register (?redirectTo=/...)
	const redirectTo = $derived(page.url.searchParams.get('redirectTo') ?? '/');
</script>

<div
	class="to-background dark:to-background flex min-h-screen items-center justify-center bg-gradient-to-b from-sky-50 px-4 py-12 dark:from-sky-950/30"
>
	<div class="w-full max-w-md">
		<a href="/" class="mb-2 flex items-center justify-center gap-0.5">
			<img
				src="/logos/logo-square.svg"
				alt="Salora"
				width="36"
				height="36"
				class="h-9 w-9 rounded-xl shadow-sm"
			/>
			<span
				class="logo font-heading flex max-h-max items-end gap-1 text-2xl text-4xl leading-[1.05] font-bold font-semibold tracking-tight"
				>alora</span
			>
		</a>

		<div class="bg-card rounded-2xl border p-6 shadow-sm sm:p-8">
			<div class="mb-6 grid gap-1.5 text-center">
				<h1 class="text-2xl font-semibold tracking-tight">
					{isRegister ? t.login.register : t.login.login}
				</h1>
				<p class="text-muted-foreground text-sm text-balance">
					{isRegister ? t.login.signUpDescription : t.login.loginDescription}
				</p>
			</div>

			{#if !isRegister}
				<form {...login.preflight(loginSchema)} class="grid gap-5" oninput={() => login.validate()}>
					<input type="hidden" name="redirectTo" value={redirectTo} />

					<div class="grid gap-2">
						<Label for="login-email">{t.login.email}</Label>
						<Input
							{...login.fields.email.as('email')}
							id="login-email"
							placeholder="johndoe@example.com"
							autocomplete="email"
							autocapitalize="none"
							spellcheck="false"
							class="h-10"
							onblur={() => (touched.email = true)}
						/>
						{#if touched.email || login.submitted}
							{#each login.fields.email.issues() ?? [] as issue}
								<p class="text-destructive text-sm">{issue.message}</p>
							{/each}
						{/if}
					</div>

					<div class="grid gap-2">
						<div class="flex items-center">
							<Label for="login-password">{t.login.password}</Label>
							<button
								type="button"
								class="text-muted-foreground hover:text-foreground ml-auto cursor-pointer border-none bg-transparent p-0 text-sm underline-offset-4 hover:underline"
							>
								{t.login.forgotPassword}
							</button>
						</div>
						<PasswordInput
							{...login.fields._password.as('password')}
							id="login-password"
							placeholder="••••••••"
							autocomplete="current-password"
							class="h-10"
							onblur={() => (touched.password = true)}
						/>
						{#if touched.password || login.submitted}
							{#each login.fields._password.issues() ?? [] as issue}
								<p class="text-destructive text-sm">{issue.message}</p>
							{/each}
						{/if}
					</div>

					<Button type="submit" disabled={login.pending} class="h-10 w-full">
						{login.pending ? t.login.loggingIn : t.login.login}
					</Button>

					{#each login.fields
						.allIssues()
						?.filter((issue) => issue.path.length === 0) ?? [] as issue}
						<p class="text-destructive text-center text-sm" role="alert">{issue.message}</p>
					{/each}
				</form>

				<div class="text-muted-foreground mt-6 border-t pt-5 text-center text-sm">
					{t.login.noAccount}
					<button
						type="button"
						class="text-foreground cursor-pointer border-none bg-transparent p-0 font-medium underline-offset-4 hover:underline"
						onclick={() => switchMode('register')}
					>
						{t.login.noAccountDescription}
					</button>
				</div>
			{:else}
				<form
					{...register.preflight(registerSchema)}
					class="grid gap-5"
					oninput={() => register.validate()}
				>
					<input type="hidden" name="redirectTo" value={redirectTo} />

					<div class="grid gap-2">
						<Label for="register-name">{t.login.name}</Label>
						<Input
							{...register.fields.name.as('text')}
							id="register-name"
							placeholder="John Doe"
							autocomplete="name"
							class="h-10"
							onblur={() => (touched.name = true)}
						/>
						{#if touched.name || register.submitted}
							{#each register.fields.name.issues() ?? [] as issue}
								<p class="text-destructive text-sm">{issue.message}</p>
							{/each}
						{/if}
					</div>

					<div class="grid gap-2">
						<Label for="register-email">{t.login.email}</Label>
						<Input
							{...register.fields.email.as('email')}
							id="register-email"
							placeholder="johndoe@example.com"
							autocomplete="email"
							autocapitalize="none"
							spellcheck="false"
							class="h-10"
							onblur={() => (touched.email = true)}
						/>
						{#if touched.email || register.submitted}
							{#each register.fields.email.issues() ?? [] as issue}
								<p class="text-destructive text-sm">{issue.message}</p>
							{/each}
						{/if}
					</div>

					<div class="grid gap-2">
						<Label for="register-password">{t.login.password}</Label>
						<PasswordInput
							{...register.fields._password.as('password')}
							id="register-password"
							placeholder="••••••••"
							autocomplete="new-password"
							class="h-10"
							onblur={() => (touched.password = true)}
						/>
						{#if touched.password || register.submitted}
							{#each register.fields._password.issues() ?? [] as issue}
								<p class="text-destructive text-sm">{issue.message}</p>
							{/each}
						{/if}
					</div>

					<Button type="submit" disabled={register.pending} class="h-10 w-full">
						{register.pending ? t.login.registering : t.login.signUp}
					</Button>

					{#each register.fields
						.allIssues()
						?.filter((issue) => issue.path.length === 0) ?? [] as issue}
						<p class="text-destructive text-center text-sm" role="alert">{issue.message}</p>
					{/each}
				</form>

				<div class="text-muted-foreground mt-6 border-t pt-5 text-center text-sm">
					{t.login.haveAccount}
					<button
						type="button"
						class="text-foreground cursor-pointer border-none bg-transparent p-0 font-medium underline-offset-4 hover:underline"
						onclick={() => switchMode('login')}
					>
						{t.login.haveAccountDescription}
					</button>
				</div>
			{/if}
		</div>
	</div>
</div>
