<script lang="ts">
	import { page } from '$app/state';
	import { login, register } from './auth.remote';
	import { loginSchema, registerSchema } from '$lib/auth-schema';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Input } from '$lib/components/ui/input/index.js';
	import { Label } from '$lib/components/ui/label/index.js';
	import { PasswordInput } from '$lib/components/ui/password-input';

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
					{isRegister ? 'Registreren' : 'Inloggen'}
				</h1>
				<p class="text-muted-foreground text-sm text-balance">
					{isRegister
						? 'Vul je naam hieronder in om een nieuw account aan te maken'
						: 'Vul je e-mailadres hieronder in om in te loggen'}
				</p>
			</div>

			{#if !isRegister}
				<form {...login.preflight(loginSchema)} class="grid gap-5" oninput={() => login.validate()}>
					<input type="hidden" name="redirectTo" value={redirectTo} />

					<div class="grid gap-2">
						<Label for="login-email">E-mail</Label>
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
							<Label for="login-password">Wachtwoord</Label>
							<button
								type="button"
								class="text-muted-foreground hover:text-foreground ml-auto cursor-pointer border-none bg-transparent p-0 text-sm underline-offset-4 hover:underline"
							>
								Wachtwoord vergeten?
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

					<Button type="submit" disabled={login.pending > 0} class="h-10 w-full">
						{login.pending ? 'Inloggen…' : 'Inloggen'}
					</Button>

					{#each login.fields
						.allIssues()
						?.filter((issue) => issue.path.length === 0) ?? [] as issue}
						<p class="text-destructive text-center text-sm" role="alert">{issue.message}</p>
					{/each}
				</form>

				<div class="text-muted-foreground mt-6 border-t pt-5 text-center text-sm">
					Nog geen account?
					<button
						type="button"
						class="text-foreground cursor-pointer border-none bg-transparent p-0 font-medium underline-offset-4 hover:underline"
						onclick={() => switchMode('register')}
					>
						Maak een account aan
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
						<Label for="register-name">Naam</Label>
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
						<Label for="register-email">E-mail</Label>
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
						<Label for="register-password">Wachtwoord</Label>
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

					<Button type="submit" disabled={register.pending > 0} class="h-10 w-full">
						{register.pending ? 'Account aanmaken…' : 'Aanmelden'}
					</Button>

					{#each register.fields
						.allIssues()
						?.filter((issue) => issue.path.length === 0) ?? [] as issue}
						<p class="text-destructive text-center text-sm" role="alert">{issue.message}</p>
					{/each}
				</form>

				<div class="text-muted-foreground mt-6 border-t pt-5 text-center text-sm">
					Heb je al een account?
					<button
						type="button"
						class="text-foreground cursor-pointer border-none bg-transparent p-0 font-medium underline-offset-4 hover:underline"
						onclick={() => switchMode('login')}
					>
						Log in
					</button>
				</div>
			{/if}
		</div>
	</div>
</div>
